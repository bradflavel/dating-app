// @vitest-environment node
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { GET as cron } from "@/app/api/cron/daily/route";
import { getDb, resetDbForTests } from "@/db/client";
import { busyExtensions, messages, passes, photos, profiles, users } from "@/db/schema";
import type { Viewer } from "@/discovery/data";
import { resetServerEnvForTests } from "@/env";
import { isMatched, likePerson } from "@/likes/data";
import type { Gender } from "@/profile/options";
import { blockPerson, listEndedConversations } from "@/safety/data";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import {
  ClosureError,
  closeOverdue,
  closePolitely,
  dismissClosureNotice,
  latestClosure,
  listClosureNotices,
  markBusy,
} from "./closure";
import { listConversations, openConversation, sendMessage } from "./data";
import { CLOSING_MESSAGES, MAX_ACTIVE_CHATS } from "./options";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("closure instead of ghosting (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;
  const savedSecret = process.env.CRON_SECRET;

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
  }, 60_000);

  afterEach(async () => {
    await getDb().delete(users);
    if (savedSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = savedSecret;
  });

  afterAll(async () => {
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  async function person(gender: Gender, name = "P"): Promise<Viewer> {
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
        interestedIn: [gender === "man" ? "woman" : "man"],
        location: sql`ST_SetSRID(ST_MakePoint(170.5, -45.87), 4326)`,
        onboardingCompletedAt: sql`now()`,
      });
    await getDb().insert(photos).values({ userId: id, position: 0, width: 900, height: 1200 });
    return { id, email };
  }

  async function chatting() {
    const alex = await person("man", "Alex");
    const maya = await person("woman", "Maya");
    await likePerson(alex, maya.id);
    await likePerson(maya, alex.id);
    await sendMessage(alex, maya.id, "Hi Maya! What's the best walk you've done around here?");
    return { alex, maya };
  }

  /** Moves every message and busy mark back in time, as if days had passed. */
  async function daysPass(days: number) {
    const shift = sql`(${days} * interval '1 day')`;
    await getDb()
      .update(messages)
      .set({ createdAt: sql`${messages.createdAt} - ${shift}` });
    await getDb()
      .update(busyExtensions)
      .set({ createdAt: sql`${busyExtensions.createdAt} - ${shift}` });
  }

  it("says whose turn it is, and nudges only them from day 3", async () => {
    const { alex, maya } = await chatting();
    expect((await openConversation(maya, alex.id))?.turn).toMatchObject({
      kind: "mine",
      nudge: false,
    });
    expect((await listConversations(alex.id))[0].turn).toMatchObject({ kind: "theirs" });

    await daysPass(3.5);
    expect((await openConversation(maya, alex.id))?.turn).toMatchObject({ nudge: true });
    expect((await openConversation(alex, maya.id))?.turn).toMatchObject({ nudge: false });
  });

  it("closes a chat 7 days into someone's turn and tells both people", async () => {
    const { alex, maya } = await chatting();
    await daysPass(8);

    // Opening the chats list is enough to close it; no scheduled job needed.
    expect(await listConversations(alex.id)).toEqual([]);
    expect(await isMatched(alex.id, maya.id)).toBe(false);
    expect((await listClosureNotices(alex.id)).map((n) => [n.firstName, n.kind])).toEqual([
      ["Maya", "they-timed-out"],
    ]);
    expect((await listClosureNotices(maya.id)).map((n) => [n.firstName, n.kind])).toEqual([
      ["Alex", "i-timed-out"],
    ]);
    // Messages are kept, Maya (who didn't reply) passes on Alex, and either can still report.
    expect(await getDb().select().from(messages)).toHaveLength(1);
    const [passed] = await getDb()
      .select()
      .from(passes)
      .where(and(eq(passes.passerId, maya.id), eq(passes.passedId, alex.id)));
    expect(passed).toBeDefined();
    expect((await listEndedConversations(alex.id)).map((c) => c.firstName)).toEqual(["Maya"]);
    await expect(sendMessage(maya, alex.id, "Sorry, so busy!")).rejects.toThrow();
  });

  it("restarts the clock on every reply", async () => {
    const { alex, maya } = await chatting();
    await daysPass(6);
    await sendMessage(maya, alex.id, "Ben Lomond, every time!");
    await daysPass(2);
    expect(await closeOverdue()).toBe(0);
    expect(await isMatched(alex.id, maya.id)).toBe(true);
  });

  it("gives an extra week once per chat for 'I'm busy', only on your turn", async () => {
    const { alex, maya } = await chatting();
    await expect(markBusy(alex.id, maya.id)).rejects.toBeInstanceOf(ClosureError);
    await daysPass(4);
    await markBusy(maya.id, alex.id);
    await expect(markBusy(maya.id, alex.id)).rejects.toThrow(/already said/);

    const convo = await openConversation(maya, alex.id);
    expect(convo?.turn).toMatchObject({ busy: true, nudge: false });
    expect(convo?.canSayBusy).toBe(false);
    expect((await openConversation(alex, maya.id))?.busy).toEqual([
      { mine: false, at: expect.any(Date) },
    ]);

    await daysPass(5); // day 9: past 7, but within 14
    expect(await closeOverdue()).toBe(0);
    await daysPass(6); // day 15
    expect(await closeOverdue()).toBe(1);
    expect(await isMatched(alex.id, maya.id)).toBe(false);
  });

  it("closes politely with a kind message, telling only the other person", async () => {
    const { alex, maya } = await chatting();
    await expect(closePolitely(maya.id, alex.id, 99)).rejects.toBeInstanceOf(ClosureError);
    await closePolitely(maya.id, alex.id, 1);

    expect(await isMatched(alex.id, maya.id)).toBe(false);
    expect(await listClosureNotices(maya.id)).toEqual([]);
    const [notice] = await listClosureNotices(alex.id);
    expect(notice).toMatchObject({ kind: "they-closed", message: CLOSING_MESSAGES[1] });
    // The goodbye is kept as a message too.
    expect((await getDb().select().from(messages)).map((m) => m.body)).toContain(
      CLOSING_MESSAGES[1],
    );
    expect(await latestClosure(alex.id, maya.id)).toMatchObject({ kind: "they-closed" });

    await dismissClosureNotice(alex.id, notice.id);
    expect(await listClosureNotices(alex.id)).toEqual([]);
    await expect(closePolitely(maya.id, alex.id, 0)).rejects.toThrow(/already ended/);
  });

  it("hides closure notices across a block", async () => {
    const { alex, maya } = await chatting();
    await closePolitely(maya.id, alex.id, 0);
    await blockPerson(maya, alex.id);
    expect(await listClosureNotices(alex.id)).toEqual([]);
    expect(await latestClosure(alex.id, maya.id)).toBeNull();
  });

  it(`caps chats someone can start at ${MAX_ACTIVE_CHATS}`, async () => {
    const alex = await person("man", "Alex");
    const others = await Promise.all(
      Array.from({ length: MAX_ACTIVE_CHATS + 1 }, (_, i) => person("woman", `W${i}`)),
    );
    for (const w of others) {
      await likePerson(alex, w.id);
      await likePerson(w, alex.id);
    }
    // Twenty chats already going (inserted directly, so the openers needn't differ).
    for (const w of others.slice(0, MAX_ACTIVE_CHATS)) {
      const [a, b] = alex.id < w.id ? [alex.id, w.id] : [w.id, alex.id];
      await getDb().insert(messages).values({ userA: a, userB: b, senderId: w.id, body: "Hi!" });
    }
    const last = others[MAX_ACTIVE_CHATS];
    const opener = "Hi there! What's been the highlight of your week so far?";
    // The chat page knows before anyone types, so it can say so instead of a message box.
    expect((await openConversation(alex, last.id))?.atChatLimit).toBe(true);
    await expect(sendMessage(alex, last.id, opener)).rejects.toThrow(/Close one politely/);
    // Replying in an existing chat is always fine, and closing one makes room.
    await sendMessage(alex, others[0].id, "Hello!");
    await closePolitely(alex.id, others[1].id, 0);
    expect((await openConversation(alex, last.id))?.atChatLimit).toBe(false);
    await sendMessage(alex, last.id, opener);
  });

  it("runs the daily job only with the cron secret", async () => {
    const { alex, maya } = await chatting();
    await daysPass(8);
    delete process.env.CRON_SECRET;
    const call = (auth?: string) =>
      cron(
        new Request("http://localhost/api/cron/daily", {
          headers: auth ? { authorization: auth } : {},
        }),
      );
    expect((await call("Bearer undefined")).status).toBe(401);
    process.env.CRON_SECRET = "a-long-random-test-secret";
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong-secret-of-other-len")).status).toBe(401);
    const ok = await call("Bearer a-long-random-test-secret");
    expect(await ok.json()).toEqual({
      closed: 1,
      reminded: 0,
      premiumChecked: 0,
      searchAlerts: 0,
      reportsDeleted: 0,
      photoFilesDeleted: 0,
      runsForgotten: 0,
      cspReportsForgotten: 0,
    });
    expect(await isMatched(alex.id, maya.id)).toBe(false);
    expect(await (await call("Bearer a-long-random-test-secret")).json()).toEqual({
      closed: 0,
      reminded: 0,
      premiumChecked: 0,
      searchAlerts: 0,
      reportsDeleted: 0,
      photoFilesDeleted: 0,
      runsForgotten: 0,
      cspReportsForgotten: 0,
    });
  });
});
