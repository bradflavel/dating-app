// @vitest-environment node
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type Stripe from "stripe";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db/client";
import {
  appRateLimits,
  jobRuns,
  likes,
  messages,
  photos,
  premiumSubscriptions,
  profiles,
  reports,
  users,
} from "@/db/schema";
import { resetServerEnvForTests } from "@/env";
import { forgetOldRuns, recentRuns, recordRun } from "@/ops/jobs";
import { deleteOldReports, deleteOrphanedPhotoFiles } from "@/ops/retention";
import { photoPath } from "@/photos/data";
import { memoryStorage, setPhotoStorageForTests } from "@/photos/storage";
import { setBillingApiForTests } from "@/premium/stripe";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import { AccountDeletionError, deleteAccount } from "./delete";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("account deletion and retention (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;
  const savedEnv = { ...process.env };
  let storage: ReturnType<typeof memoryStorage>;
  let stripeCalls: string[];
  let stripeFails: boolean;
  let subscriptionEnvironment: string;

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
  }, 60_000);

  beforeEach(() => {
    storage = memoryStorage();
    setPhotoStorageForTests(storage);
    stripeCalls = [];
    stripeFails = false;
    subscriptionEnvironment = "local";
    process.env.STRIPE_SECRET_KEY = "sk_test_not-a-real-key";
    process.env.STRIPE_PRICE_ID = "price_test";
    resetServerEnvForTests();
    const fail = () => {
      if (stripeFails) throw new Error("Stripe is down");
    };
    setBillingApiForTests({
      subscription: async (id) => {
        fail();
        return {
          id,
          status: "active",
          metadata: { environment: subscriptionEnvironment },
        } as unknown as Stripe.Subscription;
      },
      cancelSubscription: async (id) => {
        fail();
        stripeCalls.push(`cancel ${id}`);
      },
      deleteCustomer: async (id) => {
        fail();
        stripeCalls.push(`delete ${id}`);
      },
      checkoutSession: async () => {
        throw new Error("unused");
      },
      createCheckout: async () => ({ url: null }),
      createPortal: async () => ({ url: "" }),
      price: async () => ({}) as Stripe.Price,
    });
  });

  afterEach(async () => {
    setPhotoStorageForTests(undefined);
    setBillingApiForTests(undefined);
    for (const key of ["STRIPE_SECRET_KEY", "STRIPE_PRICE_ID", "VERCEL_ENV"]) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    resetServerEnvForTests();
    await getDb().delete(users);
    await getDb().delete(reports);
    await getDb().delete(appRateLimits);
    await getDb().delete(jobRuns);
  });

  afterAll(async () => {
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  async function person(name: string) {
    const id = randomUUID();
    await getDb()
      .insert(users)
      .values({ id, name, email: `${id}@example.com` });
    await getDb()
      .insert(profiles)
      .values({
        userId: id,
        firstName: name,
        birthdate: "1994-01-01",
        gender: "man",
        interestedIn: ["woman"],
        location: sql`ST_SetSRID(ST_MakePoint(170.5, -45.87), 4326)`,
        onboardingCompletedAt: sql`now()`,
      });
    const [photo] = await getDb()
      .insert(photos)
      .values({ userId: id, position: 0, width: 900, height: 1200 })
      .returning({ id: photos.id });
    for (const v of ["large", "thumb"] as const) {
      await storage.put(photoPath(photo.id, v), Buffer.from("x"), "image/webp");
    }
    return { id, photoId: photo.id };
  }

  async function givePremium(userId: string) {
    await getDb()
      .insert(premiumSubscriptions)
      .values({
        userId,
        stripeCustomerId: "cus_alex",
        stripeSubscriptionId: "sub_alex",
        status: "active",
        currentPeriodEnd: new Date(Date.now() + 86400_000),
        cancelAtPeriodEnd: false,
        stripeCreatedAt: new Date(),
      });
  }

  it("deletes the account, everything that belongs to it and its photo files", async () => {
    const alex = await person("Alex");
    const maya = await person("Maya");
    await getDb().insert(likes).values({ likerId: alex.id, likedId: maya.id });
    await getDb()
      .insert(messages)
      .values({
        userA: [alex.id, maya.id].sort()[0],
        userB: [alex.id, maya.id].sort()[1],
        senderId: alex.id,
        body: "hello there",
      });
    await getDb()
      .insert(appRateLimits)
      .values({ key: `likes:${alex.id}`, windowStart: sql`now()`, count: 1 });
    await getDb()
      .insert(appRateLimits)
      .values({ key: `likes:${maya.id}`, windowStart: sql`now()`, count: 1 });
    await getDb()
      .insert(reports)
      .values({
        reporterId: maya.id,
        reportedId: alex.id,
        reason: "fake",
        profile: {
          firstName: "Alex",
          age: 32,
          gender: "man",
          isDemo: false,
          interests: [],
          photoIds: [],
        },
      });

    await deleteAccount(alex.id);

    expect((await getDb().select().from(users)).map((u) => u.id)).toEqual([maya.id]);
    expect(await getDb().select().from(likes)).toEqual([]);
    expect(await getDb().select().from(messages)).toEqual([]);
    expect([...storage.files.keys()].every((p) => p.includes(maya.photoId))).toBe(true);
    expect((await getDb().select().from(appRateLimits)).map((r) => r.key)).toEqual([
      `likes:${maya.id}`,
    ]);
    // Reports are evidence and stay (deleted a year after they're resolved).
    expect(await getDb().select().from(reports)).toHaveLength(1);
  });

  it("cancels Premium first, and deletes the Stripe customer only in production", async () => {
    const alex = await person("Alex");
    await givePremium(alex.id);
    await deleteAccount(alex.id);
    expect(stripeCalls).toEqual(["cancel sub_alex"]);

    const sam = await person("Sam");
    await getDb().insert(premiumSubscriptions).values({
      userId: sam.id,
      stripeCustomerId: "cus_sam",
      stripeSubscriptionId: "sub_sam",
      status: "active",
      currentPeriodEnd: new Date(),
      cancelAtPeriodEnd: false,
      stripeCreatedAt: new Date(),
    });
    process.env.VERCEL_ENV = "production";
    subscriptionEnvironment = "production";
    stripeCalls = [];
    await deleteAccount(sam.id);
    expect(stripeCalls).toEqual(["cancel sub_sam", "delete cus_sam"]);
  });

  it("never cancels another environment's subscription (a preview's copy of production)", async () => {
    const alex = await person("Alex");
    await givePremium(alex.id);
    subscriptionEnvironment = "production";
    await deleteAccount(alex.id);
    expect(stripeCalls).toEqual([]);
    expect(await getDb().select().from(users)).toEqual([]);
  });

  it("deletes nothing if Premium can't be cancelled", async () => {
    const alex = await person("Alex");
    await givePremium(alex.id);
    stripeFails = true;
    await expect(deleteAccount(alex.id)).rejects.toBeInstanceOf(AccountDeletionError);
    expect(await getDb().select().from(users)).toHaveLength(1);
    expect(storage.files.size).toBe(2);
  });

  it("deletes resolved reports after a year, and keeps open and recent ones", async () => {
    const profile = {
      firstName: "X",
      age: 30,
      gender: "man" as const,
      isDemo: false,
      interests: [],
      photoIds: [],
    };
    const base = { reason: "fake" as const, profile };
    await getDb()
      .insert(reports)
      .values([
        {
          ...base,
          reporterId: "a",
          reportedId: "b",
          status: "dismissed",
          resolvedAt: sql`now() - interval '400 days'`,
        },
        {
          ...base,
          reporterId: "a",
          reportedId: "c",
          status: "actioned",
          resolvedAt: sql`now() - interval '30 days'`,
        },
        {
          ...base,
          reporterId: "a",
          reportedId: "d",
          status: "open",
          createdAt: sql`now() - interval '500 days'`,
        },
      ]);
    expect(await deleteOldReports()).toBe(1);
    expect((await getDb().select().from(reports)).map((r) => r.reportedId).sort()).toEqual([
      "c",
      "d",
    ]);
  });

  it("deletes photo files nothing points to, once they're old enough", async () => {
    const alex = await person("Alex");
    const old = new Date(Date.now() - 3 * 86400_000);
    const orphan = randomUUID();
    const young = randomUUID();
    await storage.put(photoPath(orphan, "large"), Buffer.from("x"), "image/webp");
    await storage.put(photoPath(young, "large"), Buffer.from("x"), "image/webp");
    await storage.put("previews/photos/old/large.webp", Buffer.from("x"), "image/webp");
    await storage.put("previews/photos/new/large.webp", Buffer.from("x"), "image/webp");
    await storage.put("something-else.txt", Buffer.from("x"), "text/plain");
    for (const p of storage.files.keys())
      if (!p.includes(young) && !p.includes("new")) storage.uploaded.set(p, old);
    storage.uploaded.set("previews/photos/old/large.webp", new Date(Date.now() - 20 * 86400_000));

    expect(await deleteOrphanedPhotoFiles(storage)).toBe(2);
    expect([...storage.files.keys()].sort()).toEqual(
      [
        photoPath(alex.photoId, "large"),
        photoPath(alex.photoId, "thumb"),
        photoPath(young, "large"),
        "previews/photos/new/large.webp",
        "something-else.txt",
      ].sort(),
    );
  });

  it("records each job run, including failures by name only", async () => {
    await recordRun("daily", async () => ({ closed: 2 }));
    await expect(
      recordRun("daily", async () => {
        throw new TypeError("secret detail about Maya");
      }),
    ).rejects.toThrow();
    const runs = await recentRuns();
    expect(runs.map((r) => [r.ok, r.summary, r.error])).toEqual([
      [false, null, "TypeError"],
      [true, { closed: 2 }, null],
    ]);
    await getDb()
      .update(jobRuns)
      .set({ startedAt: sql`now() - interval '100 days'` });
    expect(await forgetOldRuns()).toBe(2);
  });
});
