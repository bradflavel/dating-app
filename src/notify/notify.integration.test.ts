// @vitest-environment node
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ClosureError, closeOverdue, closePolitely, markBusy } from "@/chat/closure";
import { sendMessage } from "@/chat/data";
import { sendReminders } from "@/chat/reminders";
import { getDb, resetDbForTests } from "@/db/client";
import { busyExtensions, messages, photos, profiles, pushSubscriptions, users } from "@/db/schema";
import type { Viewer } from "@/discovery/data";
import { resetServerEnvForTests } from "@/env";
import { likePerson } from "@/likes/data";
import { suspendAccount } from "@/moderation/data";
import type { Gender } from "@/profile/options";
import { PushSubscriptionError, removeSubscription, saveSubscription } from "@/push/data";
import { pushTo, setPushSenderForTests } from "@/push/server";
import { channelFor, setRealtimePublisherForTests, tokenRequestFor } from "@/realtime/server";
import { blockPerson } from "@/safety/data";
import { createTestDatabase, type TestDatabase } from "@/test/database";

const adminUrl = process.env.TEST_DATABASE_URL;
const opener = "Hi Maya! What's the best walk you've done around here?";

describe.skipIf(!adminUrl)("notifications (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;
  let pushes: { endpoint: string; title: string; body: string; url: string }[] = [];
  let signals: string[] = [];
  let failWith: number | null = null;
  let failBody = "";

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
  }, 60_000);

  beforeEach(() => {
    pushes = [];
    signals = [];
    failWith = null;
    failBody = "";
    setPushSenderForTests(async (subscription, payload) => {
      if (failWith) {
        throw Object.assign(new Error("push failed"), { statusCode: failWith, body: failBody });
      }
      pushes.push({ endpoint: subscription.endpoint, ...JSON.parse(payload) });
    });
    setRealtimePublisherForTests(async (channel) => {
      signals.push(channel);
    });
  });

  afterEach(async () => {
    setPushSenderForTests(undefined);
    setRealtimePublisherForTests(undefined);
    await getDb().delete(users);
  });

  afterAll(async () => {
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  async function person(gender: Gender, name: string): Promise<Viewer & { device: string }> {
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
    const device = `https://fcm.googleapis.com/fcm/send/${id}`;
    await saveSubscription(id, { endpoint: device, keys: { p256dh: "BPub", auth: "auth" } });
    return { id, email, device };
  }

  async function chatting() {
    const alex = await person("man", "Alex");
    const maya = await person("woman", "Maya");
    await likePerson(alex, maya.id);
    await likePerson(maya, alex.id);
    pushes = [];
    signals = [];
    await sendMessage(alex, maya.id, opener);
    return { alex, maya };
  }

  const daysPass = async (days: number) => {
    const shift = sql`(${days} * interval '1 day')`;
    await getDb()
      .update(messages)
      .set({ createdAt: sql`${messages.createdAt} - ${shift}` });
    await getDb()
      .update(busyExtensions)
      .set({ createdAt: sql`${busyExtensions.createdAt} - ${shift}` });
  };

  it("signals both people and pushes the recipient a line that never includes the message", async () => {
    const { alex, maya } = await chatting();
    expect(new Set(signals)).toEqual(new Set([channelFor(alex.id), channelFor(maya.id)]));
    expect(pushes).toEqual([
      {
        endpoint: maya.device,
        title: "Alex",
        body: "Sent you a message",
        url: `/chat/${alex.id}`,
        tag: `chat-${alex.id}`,
      },
    ]);
    expect(JSON.stringify(pushes)).not.toContain("walk");
  });

  it("tells the first liker about a new match, once", async () => {
    const alex = await person("man", "Alex");
    const maya = await person("woman", "Maya");
    await likePerson(alex, maya.id);
    expect(pushes).toEqual([]);
    await likePerson(maya, alex.id);
    expect(pushes.map((p) => [p.endpoint, p.title])).toEqual([[alex.device, "It's a match"]]);
    await likePerson(maya, alex.id);
    expect(pushes).toHaveLength(1);
  });

  it("tells the other person when a chat is closed politely, and both after a timeout", async () => {
    const polite = await chatting();
    pushes = [];
    await closePolitely(polite.maya.id, polite.alex.id, 0);
    expect(pushes.map((p) => [p.endpoint, p.title])).toEqual([
      [polite.alex.device, "Maya closed your chat"],
    ]);

    await getDb().delete(users);
    const quiet = await chatting();
    await daysPass(8);
    pushes = [];
    await closeOverdue();
    expect(new Set(pushes.map((p) => `${p.endpoint} ${p.title}`))).toEqual(
      new Set([
        `${quiet.alex.device} Your chat with Maya closed`,
        `${quiet.maya.device} Your chat with Alex closed`,
      ]),
    );
  });

  it("refreshes screens on a block but never announces it", async () => {
    const { alex, maya } = await chatting();
    pushes = [];
    signals = [];
    await blockPerson(maya, alex.id);
    expect(pushes).toEqual([]);
    expect(new Set(signals)).toEqual(new Set([channelFor(alex.id), channelFor(maya.id)]));
  });

  it("sends a day-3 reminder once per turn, and not after 'I'm busy'", async () => {
    const { alex, maya } = await chatting();
    pushes = [];
    await daysPass(2);
    expect(await sendReminders()).toBe(0);
    await daysPass(1.5);
    expect(await sendReminders()).toBe(1);
    expect(pushes.map((p) => [p.endpoint, p.title])).toEqual([
      [maya.device, "Alex is waiting for your reply"],
    ]);
    expect(await sendReminders()).toBe(0);

    // A reply starts Alex's turn; he's reminded once it's been 3 days.
    await sendMessage(maya, alex.id, "Ben Lomond, every time!");
    await daysPass(3.5);
    expect(await sendReminders()).toBe(1);
    // After that, Maya's turn: busy means no reminder.
    await sendMessage(alex, maya.id, "Noted, thanks!");
    await markBusy(maya.id, alex.id);
    await daysPass(3.5);
    expect(await sendReminders()).toBe(0);
  });

  it("goes quiet about a suspended person: no reminders, closures or devices left", async () => {
    const { alex, maya } = await chatting();
    await suspendAccount(alex.id, "mod@example.com", "test");
    expect(await getDb().select().from(pushSubscriptions)).toHaveLength(1); // Maya's only
    pushes = [];
    await daysPass(3.5);
    expect(await sendReminders()).toBe(0);
    await daysPass(5);
    expect(await closeOverdue()).toBe(0);
    await expect(closePolitely(maya.id, alex.id, 0)).rejects.toBeInstanceOf(ClosureError);
    await expect(markBusy(maya.id, alex.id)).rejects.toBeInstanceOf(ClosureError);
    expect(pushes).toEqual([]);
  });

  it("only accepts real push services, and moves a device to whoever signs in on it", async () => {
    const alex = await person("man", "Alex");
    const sam = await person("man", "Sam");
    await expect(
      saveSubscription(alex.id, {
        endpoint: "https://169.254.169.254/latest/meta-data",
        keys: { p256dh: "x", auth: "y" },
      }),
    ).rejects.toBeInstanceOf(PushSubscriptionError);

    await saveSubscription(sam.id, { endpoint: alex.device, keys: { p256dh: "x", auth: "y" } });
    await pushTo(alex.id, { title: "t", body: "b", url: "/", tag: "t" });
    expect(pushes).toEqual([]);
    // Alex can't remove a device that's now Sam's.
    await removeSubscription(alex.id, alex.device);
    expect(await getDb().select().from(pushSubscriptions)).toHaveLength(2);
  });

  it("forgets expired devices, but keeps them when the push service rejects our keys", async () => {
    const alex = await person("man", "Alex");
    failWith = 403;
    await pushTo(alex.id, { title: "t", body: "b", url: "/", tag: "t" });
    expect(await getDb().select().from(pushSubscriptions)).toHaveLength(1);
    // Apple's way of saying the same thing (a preview's copy of a production device).
    failWith = 400;
    failBody = '{"reason":"VapidPkHashMismatch"}';
    expect(await pushTo(alex.id, { title: "t", body: "b", url: "/", tag: "t" })).toEqual({
      sent: 0,
      wrongKey: 1,
      failed: 0,
    });
    // Anything else is logged and skipped: it never fails what triggered the push.
    failWith = 500;
    failBody = "";
    expect(await pushTo(alex.id, { title: "t", body: "b", url: "/", tag: "t" })).toMatchObject({
      failed: 1,
    });
    expect(await getDb().select().from(pushSubscriptions)).toHaveLength(1);
    failWith = 410;
    await pushTo(alex.id, { title: "t", body: "b", url: "/", tag: "t" });
    expect(await getDb().select().from(pushSubscriptions)).toEqual([]);
  });

  it("gives each person a real-time token for their own channel only", async () => {
    const saved = process.env.ABLY_API_KEY;
    process.env.ABLY_API_KEY = "appId.keyId:not-a-real-secret";
    try {
      const token = await tokenRequestFor("user-1");
      expect(JSON.parse(String(token?.capability))).toEqual({
        [channelFor("user-1")]: ["subscribe"],
      });
      expect(token?.clientId).toBe("user-1");
    } finally {
      if (saved === undefined) delete process.env.ABLY_API_KEY;
      else process.env.ABLY_API_KEY = saved;
    }
  });
});
