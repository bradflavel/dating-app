// @vitest-environment node
import { randomUUID } from "node:crypto";
import { eq, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db/client";
import { likes, photos, profiles, users } from "@/db/schema";
import { countLikesYou, listDiscover } from "@/discovery/data";
import { resetServerEnvForTests } from "@/env";
import { getPhotoFile } from "@/photos/data";
import { memoryStorage, setPhotoStorageForTests } from "@/photos/storage";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import { CROWD_BATCH, CROWD_POOL_SIZE, crowdPhotoPath } from "./crowd";
import { clearCrowd, countDemoProfiles, crowdSize, DemoSeedError, growCrowd } from "./seed";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("load-test crowd (real Postgres)", () => {
  let database: TestDatabase;
  const storage = memoryStorage();
  const saved = {
    url: process.env.DATABASE_URL,
    testers: process.env.DEMO_TESTER_EMAILS,
    vercelEnv: process.env.VERCEL_ENV,
  };
  const restore = (name: string, value: string | undefined) => {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  };

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
    setPhotoStorageForTests(storage);
  }, 60_000);

  afterAll(async () => {
    setPhotoStorageForTests(undefined);
    restore("DEMO_TESTER_EMAILS", saved.testers);
    restore("VERCEL_ENV", saved.vercelEnv);
    await resetDbForTests();
    restore("DATABASE_URL", saved.url);
    resetServerEnvForTests();
    await database?.drop();
  });

  async function person(email = `${randomUUID()}@example.com`) {
    const id = randomUUID();
    await getDb().insert(users).values({ id, name: "Real", email });
    await getDb()
      .insert(profiles)
      .values({
        userId: id,
        firstName: "Real",
        birthdate: "1994-03-10",
        gender: "woman",
        interestedIn: ["man"],
        ageMin: 18,
        ageMax: 100,
        maxDistanceKm: 200,
        location: sql`ST_SetSRID(ST_MakePoint(174.76, -36.85), 4326)`,
        onboardingCompletedAt: sql`now()`,
      });
    return { id, email };
  }

  it("is refused in production", async () => {
    const tester = await person();
    process.env.VERCEL_ENV = "production";
    await expect(growCrowd(tester.id)).rejects.toBeInstanceOf(DemoSeedError);
    await expect(clearCrowd()).rejects.toBeInstanceOf(DemoSeedError);
    restore("VERCEL_ENV", saved.vercelEnv);
  });

  it("adds realistic people only testers see, serves their photos from the pool, and removes them", async () => {
    const tester = await person();
    const someoneElse = await person();
    process.env.DEMO_TESTER_EMAILS = tester.email;
    // Open to everyone, so the only filters that can hide a liker are the liker's own.
    await getDb()
      .update(profiles)
      .set({ interestedIn: ["woman", "man", "nonbinary"] })
      .where(eq(profiles.userId, tester.id));

    expect(await growCrowd(tester.id)).toBe(CROWD_BATCH);
    expect(await crowdSize()).toBe(CROWD_BATCH);
    // Hand-made demo profiles are counted separately.
    expect(await countDemoProfiles()).toBe(0);

    const crowd = like(profiles.userId, "crowd_%");
    const rows = await getDb()
      .select({ isDemo: profiles.isDemo, gender: profiles.gender })
      .from(profiles)
      .where(crowd);
    expect(rows.every((r) => r.isDemo)).toBe(true);
    expect(new Set(rows.map((r) => r.gender))).toEqual(new Set(["woman", "man", "nonbinary"]));

    // Only testers see them, and the visibility rule still decides who exactly.
    const seen = await listDiscover(tester, { sort: "nearest", pages: 1 });
    expect(seen.total).toBeGreaterThan(100);
    expect(seen.total).toBeLessThan(CROWD_BATCH);
    expect((await listDiscover(someoneElse, { sort: "nearest", pages: 1 })).total).toBe(0);

    // Some like the tester, and only people who could have seen them: with the tester open
    // to everyone, every liker is listed in "Likes you" and none is left outside.
    const likers = await getDb().select().from(likes).where(eq(likes.likedId, tester.id));
    expect(likers.length).toBeGreaterThan(5);
    expect(likers.length).toBeLessThan(300);
    expect(await countLikesYou(tester)).toBe(likers.length);
    const listed = await listDiscover(tester, { sort: "newest", pages: 20, likesYou: true });
    expect(listed.total).toBe(likers.length);

    // Photos come from the shared pool, which is written once.
    expect(storage.files.size).toBe(CROWD_POOL_SIZE * 2);
    const [photo] = await getDb()
      .select({ id: photos.id })
      .from(photos)
      .where(eq(photos.userId, seen.people[0].userId))
      .limit(1);
    const file = await getPhotoFile(tester, photo.id, "thumb");
    expect(file).not.toBeNull();
    expect(storage.files.has(crowdPhotoPath(photo.id, "thumb"))).toBe(true);
    expect(await getPhotoFile(someoneElse, photo.id, "thumb")).toBeNull();

    expect(await clearCrowd()).toBe(CROWD_BATCH);
    expect(await crowdSize()).toBe(0);
    expect(await getDb().select().from(likes).where(eq(likes.likedId, tester.id))).toHaveLength(0);
    // Real people are untouched.
    expect(await getDb().select().from(users).where(eq(users.id, tester.id))).toHaveLength(1);
  }, 120_000);
});
