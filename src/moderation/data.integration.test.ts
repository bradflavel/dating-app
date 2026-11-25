// @vitest-environment node
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { getAuth, resetAuthForTests } from "@/auth/server";
import { listConversations, sendMessage } from "@/chat/data";
import { getDb, resetDbForTests } from "@/db/client";
import { photos, profiles, reports, sessions, suspensions, users } from "@/db/schema";
import { isVisibleTo, type Viewer } from "@/discovery/data";
import { resetServerEnvForTests } from "@/env";
import { likePerson } from "@/likes/data";
import { canViewPhotos } from "@/photos/access";
import type { Gender } from "@/profile/options";
import { reportPerson } from "@/safety/data";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import {
  dismissReport,
  isSuspended,
  liftSuspension,
  listOpenReports,
  listSuspended,
  suspendAccount,
} from "./data";

const adminUrl = process.env.TEST_DATABASE_URL;
const MOD = "mod@example.com";
const ENV_KEYS = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "MODERATOR_EMAILS",
] as const;

describe.skipIf(!adminUrl)("moderation (real Postgres)", () => {
  let database: TestDatabase;
  const saved: Partial<Record<(typeof ENV_KEYS)[number], string>> = {};

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    Object.assign(process.env, {
      DATABASE_URL: database.url,
      BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters-long",
      BETTER_AUTH_URL: "http://localhost:3000",
      GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "test-google-secret",
      MODERATOR_EMAILS: MOD,
    });
    resetServerEnvForTests();
    resetAuthForTests();
    await resetDbForTests();
  }, 60_000);

  afterEach(async () => {
    await getDb().delete(users);
    await getDb().delete(reports);
    await getDb().delete(suspensions);
  });

  afterAll(async () => {
    await resetDbForTests();
    resetAuthForTests();
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    resetServerEnvForTests();
    await database?.drop();
  });

  async function person(gender: Gender, name = "P", email?: string): Promise<Viewer> {
    const id = randomUUID();
    const address = email ?? `${id}@example.com`;
    await getDb().insert(users).values({ id, name, email: address });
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
    return { id, email: address };
  }

  const createSession = async (userId: string) =>
    (await getAuth().$context).internalAdapter.createSession(userId);

  it("queues reports oldest first, with the conversation and how often the person was reported", async () => {
    const alex = await person("man", "Alex");
    const ben = await person("man", "Ben");
    const maya = await person("woman", "Maya");
    await likePerson(alex, maya.id);
    await likePerson(maya, alex.id);
    await sendMessage(alex, maya.id, "Hi Maya, that hiking photo looks amazing!");
    await reportPerson(alex, maya.id, { reason: "fake", details: "Photos look stolen" });
    await reportPerson(ben, maya.id, { reason: "inappropriate", details: "" });

    const queue = await listOpenReports();
    expect(queue.map((r) => [r.reporterName, r.reason, r.openAboutThem])).toEqual([
      ["Alex", "fake", 2],
      ["Ben", "inappropriate", 2],
    ]);
    expect(queue[0].messages.map((m) => [m.fromReported, m.body])).toEqual([
      [false, "Hi Maya, that hiking photo looks amazing!"],
    ]);
    expect(queue[1].messages).toEqual([]);
  });

  it("suspends an account: signed out, hidden from everyone, and its reports closed", async () => {
    const alex = await person("man", "Alex");
    const maya = await person("woman", "Maya");
    const sara = await person("woman", "Sara");
    await likePerson(sara, alex.id);
    await likePerson(alex, sara.id);
    await reportPerson(maya, alex.id, { reason: "harassment", details: "" });
    await createSession(alex.id);

    await suspendAccount(alex.id, MOD, "Harassment");

    expect(await getDb().select().from(sessions).where(eq(sessions.userId, alex.id))).toEqual([]);
    expect(await isSuspended(alex.id)).toBe(true);
    // Even his match can't see him, list the conversation or message him.
    expect(await isVisibleTo(sara, alex.id)).toBe(false);
    expect(await listConversations(sara.id)).toEqual([]);
    await expect(
      sendMessage(sara, alex.id, "Hello? Are you still around at all?"),
    ).rejects.toThrow();
    const [report] = await getDb().select().from(reports);
    expect(report).toMatchObject({ status: "actioned", resolvedBy: MOD });
    expect(await listOpenReports()).toEqual([]);
    expect((await listSuspended()).map((s) => s.firstName)).toEqual(["Alex"]);
  });

  it("refuses new sessions for a suspended account, including the same email as a new user", async () => {
    const alex = await person("man", "Alex", "Alex@Example.com");
    const maya = await person("woman", "Maya");
    await suspendAccount(alex.id, MOD, "Scam");

    await expect(createSession(alex.id)).rejects.toMatchObject({
      body: { code: "ACCOUNT_SUSPENDED" },
    });
    await expect(createSession(maya.id)).resolves.toMatchObject({ userId: maya.id });

    // The same Google email signing up again as a fresh account is still refused.
    await getDb().delete(users).where(eq(users.id, alex.id));
    const again = await person("man", "Alex", "alex@example.com");
    expect(await isSuspended(again.id)).toBe(true);
    await expect(createSession(again.id)).rejects.toMatchObject({
      body: { code: "ACCOUNT_SUSPENDED" },
    });
  });

  it("can undo a suspension", async () => {
    const alex = await person("man", "Alex");
    const maya = await person("woman", "Maya");
    await suspendAccount(alex.id, MOD, "Mistake");
    await liftSuspension(alex.id);
    expect(await isSuspended(alex.id)).toBe(false);
    expect(await isVisibleTo(maya, alex.id)).toBe(true);
    await expect(createSession(alex.id)).resolves.toMatchObject({ userId: alex.id });
  });

  it("dismisses a report without touching the account", async () => {
    const alex = await person("man", "Alex");
    const maya = await person("woman", "Maya");
    await reportPerson(maya, alex.id, { reason: "other", details: "Just didn't like him" });
    const [{ id }] = await listOpenReports();
    await dismissReport(id, MOD, "Not against the rules");
    const [report] = await getDb().select().from(reports);
    expect(report).toMatchObject({ status: "dismissed", resolutionNote: "Not against the rules" });
    expect(await isSuspended(alex.id)).toBe(false);
  });

  it("lets moderators see the photos of reported people only", async () => {
    const alex = await person("man", "Alex");
    const maya = await person("woman", "Maya");
    // Moderators are ordinary accounts that can't otherwise see these people.
    const mod = await person("man", "Mod", MOD);
    const nobody = await person("man", "Nobody");
    for (const id of [mod.id, nobody.id]) {
      await getDb()
        .update(profiles)
        .set({ interestedIn: ["man"] })
        .where(eq(profiles.userId, id));
    }
    expect(await canViewPhotos(mod, maya.id)).toBe(false);

    await reportPerson(alex, maya.id, { reason: "inappropriate", details: "" });
    expect(await canViewPhotos(mod, maya.id)).toBe(true);
    expect(await canViewPhotos(mod, alex.id)).toBe(false);
    expect(await canViewPhotos(nobody, maya.id)).toBe(false);
  });
});
