// @vitest-environment node
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db/client";
import { likes, photos, profiles, users } from "@/db/schema";
import { listDiscover } from "@/discovery/data";
import { likePerson, passPerson } from "@/likes/data";
import { resetServerEnvForTests } from "@/env";
import { memoryStorage, setPhotoStorageForTests } from "@/photos/storage";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import {
  countDemoProfiles,
  countRemovableDemoProfiles,
  createDemoProfiles,
  demoMatchesWaiting,
  DemoSeedError,
  makeDemosLikeTester,
  removeDemoProfiles,
} from "./seed";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("demo profiles (real Postgres)", () => {
  let database: TestDatabase;
  const storage = memoryStorage();
  const savedUrl = process.env.DATABASE_URL;
  const savedTesters = process.env.DEMO_TESTER_EMAILS;

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
    setPhotoStorageForTests(storage);
  }, 60_000);

  afterAll(async () => {
    setPhotoStorageForTests(undefined);
    if (savedTesters === undefined) delete process.env.DEMO_TESTER_EMAILS;
    else process.env.DEMO_TESTER_EMAILS = savedTesters;
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  async function realPerson(onboarded = true) {
    const id = randomUUID();
    const email = `${id}@example.com`;
    await getDb().insert(users).values({ id, name: "Real", email });
    await getDb()
      .insert(profiles)
      .values({
        userId: id,
        firstName: "Real",
        birthdate: "1992-06-10",
        gender: "man",
        interestedIn: ["woman"],
        location: sql`ST_SetSRID(ST_MakePoint(170.5, -45.87), 4326)`,
        onboardingCompletedAt: onboarded ? sql`now()` : null,
      });
    return { id, email };
  }

  it("needs a finished profile to place demo people around", async () => {
    const unfinished = await realPerson(false);
    await expect(createDemoProfiles(unfinished.id, 1)).rejects.toBeInstanceOf(DemoSeedError);
  });

  it("creates demo people only testers can see, and removes them completely", async () => {
    const tester = await realPerson();
    const someoneElse = await realPerson();
    process.env.DEMO_TESTER_EMAILS = tester.email;

    expect(await createDemoProfiles(tester.id, 30)).toBe(30);
    expect(await countDemoProfiles()).toBe(30);
    expect(storage.files.size).toBe(60); // two stored sizes per generated photo

    const seen = await listDiscover(tester, { sort: "common", pages: 5 });
    expect(seen.people.every((p) => p.isDemo)).toBe(true);
    // Most fit both ways; roughly one in five deliberately doesn't.
    expect(seen.total).toBeGreaterThan(10);
    expect(seen.total).toBeLessThanOrEqual(30);

    expect((await listDiscover(someoneElse, { sort: "common", pages: 5 })).total).toBe(0);

    // Names don't repeat until the list runs out (18 women's names for 30 women).
    const names = await getDb()
      .select({ name: profiles.firstName })
      .from(profiles)
      .where(eq(profiles.isDemo, true));
    expect(new Set(names.map((n) => n.name)).size).toBe(18);

    // Some have already liked the tester, so matches can be tried.
    const preLiked = await getDb().select().from(likes).where(eq(likes.likedId, tester.id));
    expect(preLiked.length).toBeGreaterThan(0);
    expect(preLiked.length).toBeLessThan(30);

    expect(await removeDemoProfiles()).toBe(30);
    expect(await countDemoProfiles()).toBe(0);
    expect(storage.files.size).toBe(0);
    // Real people are untouched.
    expect(await getDb().select().from(users).where(eq(users.id, tester.id))).toHaveLength(1);
  }, 60_000);

  it("says how many matches are waiting, and can add more likes from demo people only", async () => {
    const tester = await realPerson();
    process.env.DEMO_TESTER_EMAILS = tester.email;
    // A real woman nearby whom the tester could see, who must never be made to like anyone.
    const real = await realPerson();
    await getDb()
      .update(profiles)
      .set({ gender: "woman", interestedIn: ["man"] })
      .where(eq(profiles.userId, real.id));
    await getDb().insert(photos).values({ userId: real.id, position: 0, width: 900, height: 1200 });
    await createDemoProfiles(tester.id, 30);

    // Decide on a couple of people: they no longer count as waiting.
    const { people } = await listDiscover(tester, { sort: "common", pages: 5, undecided: true });
    const demos = people.filter((p) => p.isDemo);
    await passPerson(tester, demos[0].userId);
    await likePerson(tester, demos[1].userId);
    const before = await demoMatchesWaiting(tester);
    expect(before.undecided).toBe(demos.length - 2);
    const likedBefore = async () =>
      new Set(
        (await getDb().select().from(likes).where(eq(likes.likedId, tester.id))).map(
          (l) => l.likerId,
        ),
      );
    const passedLikedAlready = (await likedBefore()).has(demos[0].userId);

    // Add likes until every undecided demo person likes the tester.
    for (let i = 0; i < 20 && (await demoMatchesWaiting(tester)).likeYou < before.undecided; i++) {
      await makeDemosLikeTester(tester);
    }
    expect((await demoMatchesWaiting(tester)).likeYou).toBe(before.undecided);
    // Never a real person, and nobody the tester already decided on.
    const after = await likedBefore();
    expect(after.has(real.id)).toBe(false);
    expect(after.has(demos[0].userId)).toBe(passedLikedAlready);

    await removeDemoProfiles();
  }, 60_000);

  it("caps how many demo profiles each tester can have", async () => {
    const tester = await realPerson();
    await expect(createDemoProfiles(tester.id, 91)).rejects.toThrow(/at most/);
  });

  it("gives each tester their own demo profiles, and removes only theirs", async () => {
    const first = await realPerson();
    const second = await realPerson();
    await createDemoProfiles(first.id, 3);
    await createDemoProfiles(second.id, 2);
    // One made before owners were recorded: any tester may remove it, nobody counts it.
    const [legacy] = await getDb()
      .select({ id: profiles.userId })
      .from(profiles)
      .where(eq(profiles.demoOwnerId, second.id))
      .limit(1);
    await getDb().update(profiles).set({ demoOwnerId: null }).where(eq(profiles.userId, legacy.id));

    expect(await countDemoProfiles(first.id)).toBe(3);
    expect(await countDemoProfiles(second.id)).toBe(1);
    expect(await countRemovableDemoProfiles(first.id)).toBe(4);

    expect(await removeDemoProfiles(first.id)).toBe(4);
    expect(await countDemoProfiles(second.id)).toBe(1);
    expect(await countDemoProfiles()).toBe(1);

    // A tester who deletes their account leaves their demo profiles unowned.
    await getDb().delete(users).where(eq(users.id, second.id));
    expect(await countRemovableDemoProfiles(first.id)).toBe(1);
    await removeDemoProfiles();
  }, 60_000);
});
