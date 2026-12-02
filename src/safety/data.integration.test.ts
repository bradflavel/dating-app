// @vitest-environment node
import { randomUUID } from "node:crypto";
import { and, eq, or, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { listConversations, NotMatchedError, openConversation, sendMessage } from "@/chat/data";
import { getDb, resetDbForTests } from "@/db/client";
import {
  likes,
  messages,
  passes,
  photos,
  profiles,
  reportMessages,
  reports,
  users,
} from "@/db/schema";
import { canSeeProfile, isVisibleTo, type Viewer } from "@/discovery/data";
import { resetServerEnvForTests } from "@/env";
import { isMatched, likePerson } from "@/likes/data";
import { canViewPhotos } from "@/photos/access";
import type { Gender } from "@/profile/options";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import {
  blockPerson,
  canActOn,
  listBlocked,
  listEndedConversations,
  reportableMessage,
  reportPerson,
  SafetyError,
  unblockPerson,
  unmatchPerson,
} from "./data";

const adminUrl = process.env.TEST_DATABASE_URL;
const opener = "Hi! I saw you like hiking. What's the best trail near here?";

describe.skipIf(!adminUrl)("safety (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
  }, 60_000);

  afterEach(async () => {
    await getDb().delete(users);
    await getDb().delete(reports);
  });

  afterAll(async () => {
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  async function person(gender: Gender, name = "P", interestedIn?: Gender[]): Promise<Viewer> {
    const id = randomUUID();
    const email = `${id}@example.com`;
    await getDb().insert(users).values({ id, name, email });
    await getDb()
      .insert(profiles)
      .values({
        userId: id,
        firstName: name,
        birthdate: "1994-01-01",
        gender,
        interestedIn: interestedIn ?? [gender === "man" ? "woman" : "man"],
        location: sql`ST_SetSRID(ST_MakePoint(170.5, -45.87), 4326)`,
        onboardingCompletedAt: sql`now()`,
      });
    await getDb().insert(photos).values({ userId: id, position: 0, width: 900, height: 1200 });
    return { id, email };
  }

  async function matchedPair() {
    const alex = await person("man", "Alex");
    const maya = await person("woman", "Maya");
    await likePerson(alex, maya.id);
    await likePerson(maya, alex.id);
    await sendMessage(alex, maya.id, opener);
    await sendMessage(maya, alex.id, "Ben Lomond, every time!");
    return { alex, maya };
  }

  const messageCount = async (a: string, b: string) => {
    const [x, y] = a < b ? [a, b] : [b, a];
    const [row] = await getDb()
      .select({ n: sql<number>`count(*)::int` })
      .from(messages)
      .where(and(eq(messages.userA, x), eq(messages.userB, y)));
    return row.n;
  };

  const likesBetween = async (a: string, b: string) =>
    getDb()
      .select()
      .from(likes)
      .where(
        or(
          and(eq(likes.likerId, a), eq(likes.likedId, b)),
          and(eq(likes.likerId, b), eq(likes.likedId, a)),
        ),
      );

  it("hides both people from each other everywhere once either blocks, even when matched", async () => {
    const { alex, maya } = await matchedPair();
    await blockPerson(maya, alex.id);

    for (const [a, b] of [
      [alex, maya],
      [maya, alex],
    ]) {
      expect(await isVisibleTo(a, b.id)).toBe(false);
      expect(await canSeeProfile(a, b.id)).toBe(false);
      expect(await canViewPhotos(a, b.id)).toBe(false);
      expect(await openConversation(a, b.id)).toBeNull();
      expect(await listConversations(a.id)).toEqual([]);
      await expect(sendMessage(a, b.id, "Are you still there?")).rejects.toBeInstanceOf(
        NotMatchedError,
      );
    }
    // The match and both likes are gone; the messages are kept for reports.
    expect(await isMatched(alex.id, maya.id)).toBe(false);
    expect(await likesBetween(alex.id, maya.id)).toEqual([]);
    expect(await messageCount(alex.id, maya.id)).toBe(2);
    expect((await listBlocked(maya.id)).map((b) => b.firstName)).toEqual(["Alex"]);
    expect(await listBlocked(alex.id)).toEqual([]);
  });

  it("brings someone back on unblock, but not the match", async () => {
    const { alex, maya } = await matchedPair();
    await blockPerson(alex, maya.id);
    await unblockPerson(alex.id, maya.id);

    expect(await isVisibleTo(alex, maya.id)).toBe(true);
    expect(await isVisibleTo(maya, alex.id)).toBe(true);
    expect(await isMatched(alex.id, maya.id)).toBe(false);
    // One like back isn't a match any more: both have to like again.
    expect(await likePerson(alex, maya.id)).toEqual({ matched: false });
  });

  it("only blocks or reports people the viewer could know about", async () => {
    const alex = await person("man", "Alex");
    // Only interested in women, so Alex and Sam never see each other.
    const sam = await person("man", "Sam", ["woman"]);
    expect(await canActOn(alex, sam.id)).toBe(false);
    expect(await canActOn(alex, alex.id)).toBe(false);
    expect(await canActOn(alex, "no-such-person")).toBe(false);
    await expect(blockPerson(alex, sam.id)).rejects.toBeInstanceOf(SafetyError);
    await expect(
      reportPerson(alex, sam.id, { reason: "fake", details: "" }),
    ).rejects.toBeInstanceOf(SafetyError);
  });

  it("ends the conversation for both on unmatch, keeps the messages and counts as a pass", async () => {
    const { alex, maya } = await matchedPair();
    await unmatchPerson(maya, alex.id);

    expect(await listConversations(alex.id)).toEqual([]);
    expect(await listConversations(maya.id)).toEqual([]);
    expect(await openConversation(alex, maya.id)).toBeNull();
    expect(await messageCount(alex.id, maya.id)).toBe(2);
    expect(await likesBetween(alex.id, maya.id)).toEqual([]);
    const [passed] = await getDb()
      .select()
      .from(passes)
      .where(and(eq(passes.passerId, maya.id), eq(passes.passedId, alex.id)));
    expect(passed).toBeDefined();
    // Alex liking Maya again can't recreate the match.
    expect(await likePerson(alex, maya.id)).toEqual({ matched: false });
    // Both can still find the conversation to report it.
    expect((await listEndedConversations(alex.id)).map((c) => c.firstName)).toEqual(["Maya"]);
    expect((await listEndedConversations(maya.id)).map((c) => c.firstName)).toEqual(["Alex"]);

    await expect(unmatchPerson(maya, alex.id)).rejects.toBeInstanceOf(SafetyError);
  });

  it("keeps its own copy of the profile and conversation in a report, and blocks", async () => {
    const { alex, maya } = await matchedPair();
    await getDb()
      .update(profiles)
      .set({ bio: "DM me elsewhere" })
      .where(eq(profiles.userId, maya.id));
    await reportPerson(alex, maya.id, { reason: "harassment", details: "  Rude after this.  " });

    const [report] = await getDb().select().from(reports);
    expect(report).toMatchObject({
      reporterId: alex.id,
      reportedId: maya.id,
      reason: "harassment",
      details: "Rude after this.",
      status: "open",
    });
    expect(report.profile).toMatchObject({
      firstName: "Maya",
      age: expect.any(Number),
      bio: "DM me elsewhere",
    });
    expect(report.profile.photoIds).toHaveLength(1);
    expect(await isVisibleTo(alex, maya.id)).toBe(false);

    // Maya deletes her account: the report and its evidence remain.
    await getDb().delete(users).where(eq(users.id, maya.id));
    const copies = await getDb()
      .select({ fromReported: reportMessages.fromReported, body: reportMessages.body })
      .from(reportMessages)
      .where(eq(reportMessages.reportId, report.id))
      .orderBy(reportMessages.sentAt);
    expect(copies).toEqual([
      { fromReported: false, body: opener },
      { fromReported: true, body: "Ben Lomond, every time!" },
    ]);
    expect(await getDb().select().from(reports)).toHaveLength(1);
  });

  it("reports one message from the chat, and only one the other person sent", async () => {
    const { alex, maya } = await matchedPair();
    const theirs = await getDb()
      .select({ id: messages.id, senderId: messages.senderId })
      .from(messages)
      .where(or(eq(messages.senderId, maya.id), eq(messages.senderId, alex.id)));
    const fromMaya = theirs.find((m) => m.senderId === maya.id)!.id;
    const fromAlex = theirs.find((m) => m.senderId === alex.id)!.id;

    // The form only shows a message Maya sent Alex.
    expect((await reportableMessage(alex, maya.id, fromMaya))?.body).toBe(
      "Ben Lomond, every time!",
    );
    expect(await reportableMessage(alex, maya.id, fromAlex)).toBeNull();
    expect(await reportableMessage(alex, maya.id, randomUUID())).toBeNull();

    // His own message can't be reported as hers, and nothing is reported or blocked.
    await expect(
      reportPerson(alex, maya.id, { reason: "harassment", details: "", messageId: fromAlex }),
    ).rejects.toBeInstanceOf(SafetyError);
    expect(await getDb().select().from(reports)).toHaveLength(0);
    expect(await isVisibleTo(alex, maya.id)).toBe(true);

    await reportPerson(alex, maya.id, { reason: "harassment", details: "", messageId: fromMaya });
    const [report] = await getDb().select().from(reports);
    expect(report.messageId).toBe(fromMaya);
    const kept = await getDb()
      .select({ id: reportMessages.messageId })
      .from(reportMessages)
      .where(eq(reportMessages.reportId, report.id));
    expect(kept.map((k) => k.id)).toContain(fromMaya);
  });

  it("lets someone report a person who blocked them after harassing them", async () => {
    const { alex, maya } = await matchedPair();
    await sendMessage(maya, alex.id, "You'll regret ignoring me.");
    await blockPerson(maya, alex.id);

    expect(await canActOn(alex, maya.id)).toBe(true);
    expect((await listEndedConversations(alex.id)).map((c) => c.firstName)).toEqual(["Maya"]);
    await reportPerson(alex, maya.id, { reason: "harassment", details: "" });
    const copies = await getDb().select().from(reportMessages);
    expect(copies.map((c) => c.body)).toContain("You'll regret ignoring me.");
  });

  it("adds nothing when the same person is reported again while a report is open", async () => {
    const { alex, maya } = await matchedPair();
    await reportPerson(alex, maya.id, { reason: "fake", details: "" });
    await reportPerson(alex, maya.id, { reason: "harassment", details: "" });
    const all = await getDb().select().from(reports);
    expect(all).toHaveLength(1);
    expect(all[0].reason).toBe("fake");
  });

  it("checks report details on the server", async () => {
    const { alex, maya } = await matchedPair();
    await expect(
      reportPerson(alex, maya.id, { reason: "other", details: "  meh  " }),
    ).rejects.toThrow("Tell us a little");
    await expect(
      reportPerson(alex, maya.id, { reason: "fake", details: "x".repeat(1001) }),
    ).rejects.toThrow("under 1000");
    expect(await getDb().select().from(reports)).toEqual([]);
    // Nothing was blocked either.
    expect(await isVisibleTo(alex, maya.id)).toBe(true);
  });
});
