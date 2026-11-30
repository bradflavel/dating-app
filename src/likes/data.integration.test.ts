// @vitest-environment node
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db/client";
import { likes, matches, photos, profiles, users } from "@/db/schema";
import {
  canSeeProfile,
  getFilters,
  getVisibleProfile,
  listDiscover,
  saveFilters,
  savePreferences,
  setDiscoverView,
  type Viewer,
} from "@/discovery/data";
import { resetServerEnvForTests } from "@/env";
import { canViewPhotos } from "@/photos/access";
import type { Gender } from "@/profile/options";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import {
  isMatched,
  likeAllowance,
  LikeLimitError,
  likePerson,
  listMatches,
  NotAvailableError,
  PassedError,
  passPerson,
} from "./data";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("likes and matches (real Postgres)", () => {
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
  const listed = async (viewer: Viewer) =>
    (await listDiscover(viewer, { sort: "common", pages: 5 })).people.map((p) => p.userId);

  it("a like back creates one match, and both people see it", async () => {
    const alex = await person("man", "Alex");
    const maya = await person("woman", "Maya");

    expect(await likePerson(alex, maya.id)).toEqual({ matched: false });
    expect(await isMatched(alex.id, maya.id)).toBe(false);
    expect(await likePerson(maya, alex.id)).toEqual({ matched: true });
    expect(await isMatched(maya.id, alex.id)).toBe(true);
    // Liking again is harmless.
    expect(await likePerson(alex, maya.id)).toEqual({ matched: true });
    expect(await getDb().select().from(matches)).toHaveLength(1);

    expect((await listMatches(alex.id)).map((m) => m.firstName)).toEqual(["Maya"]);
    expect((await listMatches(maya.id)).map((m) => m.firstName)).toEqual(["Alex"]);
  });

  it("never misses a match when two people like each other at the same moment", async () => {
    // Repeated, because a race only shows up some of the time.
    for (let i = 0; i < 10; i++) {
      const alex = await person("man");
      const maya = await person("woman");
      const results = await Promise.all([likePerson(alex, maya.id), likePerson(maya, alex.id)]);
      expect(results.filter((r) => r.matched)).toHaveLength(1);
      expect(await isMatched(alex.id, maya.id)).toBe(true);
    }
    expect(await getDb().select().from(matches)).toHaveLength(10);
  });

  it("only allows liking or passing someone you can see in Discover", async () => {
    const alex = await person("man");
    const anotherMan = await person("man");
    const demo = await person("woman", "Demo", true);
    await expect(likePerson(alex, anotherMan.id)).rejects.toBeInstanceOf(NotAvailableError);
    await expect(likePerson(alex, alex.id)).rejects.toBeInstanceOf(NotAvailableError);
    await expect(likePerson(alex, demo.id)).rejects.toBeInstanceOf(NotAvailableError);
    await expect(likePerson(alex, "no-such-person")).rejects.toBeInstanceOf(NotAvailableError);
    await expect(passPerson(alex, anotherMan.id)).rejects.toBeInstanceOf(NotAvailableError);
    expect(await getDb().select().from(likes)).toEqual([]);
  });

  it("enforces the like limit per rolling 24 hours, even when likes race", async () => {
    const alex = await person("man");
    const women = await Promise.all(Array.from({ length: 6 }, () => person("woman")));
    // One like from 25 hours ago has already come back.
    await getDb()
      .insert(likes)
      .values({
        likerId: alex.id,
        likedId: women[5].id,
        createdAt: sql`now() - interval '25 hours'`,
      });

    const results = await Promise.allSettled(
      women.slice(0, 5).map((w) => likePerson(alex, w.id, 3)),
    );
    const refused = results.filter((r) => r.status === "rejected");
    expect(refused).toHaveLength(2);
    for (const r of refused) expect(r.reason).toBeInstanceOf(LikeLimitError);
    expect(await likeAllowance(alex.id, 3)).toEqual({ limit: 3, used: 3, remaining: 0 });
  });

  it("keeps liked and matched people in Discover, marked, and hides passed people", async () => {
    const alex = await person("man");
    const [liked, passed, matched, untouched] = await Promise.all([
      person("woman"),
      person("woman"),
      person("woman"),
      person("woman"),
    ]);
    await likePerson(alex, liked.id);
    await passPerson(alex, passed.id);
    await likePerson(matched, alex.id);
    await likePerson(alex, matched.id);

    const relations = async () =>
      Object.fromEntries(
        (await listDiscover(alex, { sort: "common", pages: 5 })).people.map((p) => [
          p.userId,
          p.relation,
        ]),
      );
    expect(await relations()).toEqual({
      [liked.id]: "liked",
      [matched.id]: "matched",
      [untouched.id]: "none",
    });

    // "Hide people I've liked or matched with".
    const base = { genders: ["woman"], ageMin: 18, ageMax: 100, maxDistanceKm: 50 } as const;
    await saveFilters(alex.id, { ...base, hideLiked: true });
    expect(await relations()).toEqual({ [untouched.id]: "none" });

    // "Show people I've passed on", marked as passed.
    await saveFilters(alex.id, { ...base, hideLiked: false, showPassed: true });
    expect((await relations())[passed.id]).toBe("passed");

    // A pass is private: the other person still sees you.
    expect(await listed(passed)).toContain(alex.id);
  });

  it("shows the swipe view only people still to decide on, whatever the list settings", async () => {
    const alex = await person("man");
    const [liked, passed, matched, untouched] = await Promise.all([
      person("woman"),
      person("woman"),
      person("woman"),
      person("woman"),
    ]);
    await likePerson(alex, liked.id);
    await passPerson(alex, passed.id);
    await likePerson(matched, alex.id);
    await likePerson(alex, matched.id);
    // Even with "show passed" on, a passed person isn't offered again to swipe on.
    const base = { genders: ["woman"], ageMin: 18, ageMax: 100, maxDistanceKm: 50 } as const;
    await saveFilters(alex.id, { ...base, showPassed: true });

    const swipe = await listDiscover(alex, { sort: "common", pages: 1, undecided: true });
    expect(swipe.total).toBe(1);
    expect(swipe.people.map((p) => p.userId)).toEqual([untouched.id]);
  });

  it("remembers each person's Discover view", async () => {
    const alex = await person("man");
    expect((await getFilters(alex.id))?.view).toBe("list");
    await setDiscoverView(alex.id, "swipe");
    expect((await getFilters(alex.id))?.view).toBe("swipe");
  });

  it("won't let a pass be liked away, because undoing a pass is a Premium feature", async () => {
    const alex = await person("man");
    const maya = await person("woman");
    await passPerson(alex, maya.id);
    await expect(likePerson(alex, maya.id)).rejects.toBeInstanceOf(PassedError);
    const profile = await getVisibleProfile(alex, maya.id);
    expect(profile?.passed).toBe(true);
    expect(profile?.liked).toBe(false);

    // And someone you've liked can't be passed.
    const sam = await person("woman");
    await likePerson(alex, sam.id);
    await passPerson(alex, sam.id);
    expect((await getVisibleProfile(alex, sam.id))?.passed).toBe(false);
  });

  it("matches keep seeing each other even after filters change", async () => {
    const alex = await person("man");
    const maya = await person("woman");
    await likePerson(alex, maya.id);
    await likePerson(maya, alex.id);

    await savePreferences(alex.id, {
      genders: ["man"],
      ageMin: 18,
      ageMax: 100,
      maxDistanceKm: 50,
    });
    expect(await canSeeProfile(alex, maya.id)).toBe(true);
    expect(await canSeeProfile(maya, alex.id)).toBe(true);
    expect(await canViewPhotos(maya, alex.id)).toBe(true);
    const profile = await getVisibleProfile(maya, alex.id);
    expect(profile?.matched).toBe(true);
    expect(profile?.discoverable).toBe(false);

    // A one-sided like gives no such access once filters exclude someone.
    const sam = await person("woman");
    await likePerson(sam, alex.id).catch(() => undefined);
    expect(await canSeeProfile(sam, alex.id)).toBe(false);
  });

  it("deleting an account removes its likes and matches", async () => {
    const alex = await person("man");
    const maya = await person("woman");
    await likePerson(alex, maya.id);
    await likePerson(maya, alex.id);
    await getDb()
      .delete(users)
      .where(sql`${users.id} = ${maya.id}`);
    expect(await getDb().select().from(likes)).toEqual([]);
    expect(await getDb().select().from(matches)).toEqual([]);
  });
});
