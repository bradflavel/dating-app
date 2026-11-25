// @vitest-environment node
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db/client";
import { messages, photos, profiles, users } from "@/db/schema";
import type { Viewer } from "@/discovery/data";
import { resetServerEnvForTests } from "@/env";
import { likePerson } from "@/likes/data";
import type { Gender } from "@/profile/options";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import {
  InvalidMessageError,
  listConversations,
  NotMatchedError,
  openConversation,
  sendMessage,
} from "./data";

const adminUrl = process.env.TEST_DATABASE_URL;
const opener = "Hi! I saw you like hiking. What's the best trail near here?";

describe.skipIf(!adminUrl)("chat (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;
  const savedTesters = process.env.DEMO_TESTER_EMAILS;

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
  }, 60_000);

  afterEach(async () => {
    await getDb().delete(users);
    if (savedTesters === undefined) delete process.env.DEMO_TESTER_EMAILS;
    else process.env.DEMO_TESTER_EMAILS = savedTesters;
  });

  afterAll(async () => {
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  async function person(gender: Gender, name = "P", isDemo = false): Promise<Viewer> {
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
        isDemo,
      });
    await getDb().insert(photos).values({ userId: id, position: 0, width: 900, height: 1200 });
    return { id, email };
  }

  async function matched(a: Viewer, b: Viewer) {
    await likePerson(a, b.id);
    await likePerson(b, a.id);
  }

  it("lets matches message each other, in order, and marks messages read", async () => {
    const alex = await person("man", "Alex");
    const maya = await person("woman", "Maya");
    await matched(alex, maya);

    await sendMessage(alex, maya.id, opener);
    await sendMessage(maya, alex.id, "Ben Lomond, every time!");
    await sendMessage(alex, maya.id, "Noted 🙂");

    const [forMaya] = await listConversations(maya.id);
    expect(forMaya).toMatchObject({ firstName: "Alex", lastBody: "Noted 🙂", unread: 2 });

    const convo = await openConversation(maya, alex.id);
    expect(convo?.messages.map((m) => [m.mine, m.body])).toEqual([
      [false, opener],
      [true, "Ben Lomond, every time!"],
      [false, "Noted 🙂"],
    ]);
    expect((await listConversations(maya.id))[0].unread).toBe(0);
    // Alex's view: his message is the latest, and Maya's reply is unread until he opens it.
    expect((await listConversations(alex.id))[0]).toMatchObject({ lastFromMe: true, unread: 1 });
    await openConversation(alex, maya.id);
    expect((await listConversations(alex.id))[0].unread).toBe(0);
  });

  it("only lets matched people message or read a conversation", async () => {
    const alex = await person("man");
    const maya = await person("woman");
    const sam = await person("woman");
    await likePerson(alex, sam.id); // a one-sided like isn't a match
    await matched(alex, maya);
    await sendMessage(alex, maya.id, opener);

    await expect(sendMessage(alex, sam.id, opener)).rejects.toBeInstanceOf(NotMatchedError);
    await expect(sendMessage(sam, maya.id, opener)).rejects.toBeInstanceOf(NotMatchedError);
    await expect(sendMessage(alex, alex.id, opener)).rejects.toBeInstanceOf(NotMatchedError);
    expect(await openConversation(sam, alex.id)).toBeNull();
    expect(await openConversation(sam, maya.id)).toBeNull();
    expect((await listConversations(sam.id)).length).toBe(0);
  });

  it("needs a 20-character first message, but not after that", async () => {
    const alex = await person("man");
    const maya = await person("woman");
    await matched(alex, maya);
    await expect(sendMessage(alex, maya.id, "hey")).rejects.toBeInstanceOf(InvalidMessageError);
    // Padding with spaces doesn't count.
    await expect(sendMessage(alex, maya.id, "hey" + " ".repeat(30) + "you")).rejects.toThrow(
      /at least 20/,
    );
    await sendMessage(alex, maya.id, opener);
    await sendMessage(maya, alex.id, "Hey!");
    await sendMessage(alex, maya.id, "Hi");
    expect(await getDb().select().from(messages)).toHaveLength(3);
  });

  it("asks people to personalise an opener that copies one they've sent before", async () => {
    const alex = await person("man");
    const [maya, ruby, zara] = await Promise.all([
      person("woman"),
      person("woman"),
      person("woman"),
    ]);
    await matched(alex, maya);
    await matched(alex, ruby);
    await matched(alex, zara);
    await sendMessage(alex, maya.id, "Hey there, how is your week going so far?");
    await expect(
      sendMessage(alex, ruby.id, "Hey there! How is your week going so far?"),
    ).rejects.toThrow(/very like this to someone else/);
    // A genuinely different opener is fine.
    await sendMessage(alex, zara.id, opener);
    // Someone else's opener doesn't count against you.
    const sam = await person("man");
    await matched(sam, ruby);
    await sendMessage(sam, ruby.id, "Hey there, how is your week going so far?");
  });

  it("never suggests an opener it would then refuse", async () => {
    const alex = await person("man");
    const [maya, ruby] = await Promise.all([person("woman"), person("woman")]);
    await matched(alex, maya);
    await matched(alex, ruby);

    const first = await openConversation(alex, maya.id);
    expect(first?.suggestions.length).toBeGreaterThan(1);
    await sendMessage(alex, maya.id, first!.suggestions[0]);

    // The idea Alex just used is no longer offered, and every one that is can be sent.
    const next = await openConversation(alex, ruby.id);
    expect(next?.suggestions).not.toContain(first!.suggestions[0]);
    expect(next?.suggestions.length).toBeGreaterThan(0);
    await sendMessage(alex, ruby.id, next!.suggestions[0]);
    // Ideas are only for a first message.
    expect((await openConversation(alex, maya.id))?.suggestions).toEqual([]);
  });

  it("rejects empty and overlong messages", async () => {
    const alex = await person("man");
    const maya = await person("woman");
    await matched(alex, maya);
    await expect(sendMessage(alex, maya.id, "   \n  ")).rejects.toBeInstanceOf(InvalidMessageError);
    await expect(sendMessage(alex, maya.id, "x".repeat(2001))).rejects.toThrow(/under 2000/);
  });

  it("stores message text exactly as plain text", async () => {
    const alex = await person("man");
    const maya = await person("woman");
    await matched(alex, maya);
    const tricky = `<script>alert("hi")</script> and 'quotes' and emoji 🎉 long enough`;
    await sendMessage(alex, maya.id, tricky);
    expect((await openConversation(maya, alex.id))?.messages[0].body).toBe(tricky);
  });

  it("has demo people answer an opener only, so both sides of a turn can be tried", async () => {
    const alex = await person("man");
    process.env.DEMO_TESTER_EMAILS = alex.email;
    const demo = await person("woman", "Demo", true);
    await matched(alex, demo);
    await sendMessage(alex, demo.id, opener);
    const convo = await openConversation(alex, demo.id);
    expect(convo?.messages.map((m) => m.mine)).toEqual([true, false]);
    expect(convo?.turn).toMatchObject({ kind: "mine" });
    await sendMessage(alex, demo.id, "Ha, nice! Mine too.");
    const after = await openConversation(alex, demo.id);
    expect(after?.messages.map((m) => m.mine)).toEqual([true, false, true]);
    expect(after?.turn).toMatchObject({ kind: "theirs" });
  });

  it("deleting an account deletes its messages", async () => {
    const alex = await person("man");
    const maya = await person("woman");
    await matched(alex, maya);
    await sendMessage(alex, maya.id, opener);
    await getDb()
      .delete(users)
      .where(sql`${users.id} = ${maya.id}`);
    expect(await getDb().select().from(messages)).toEqual([]);
  });
});
