// @vitest-environment node
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db/client";
import { interests, photos, profileInterests, profiles, users } from "@/db/schema";
import { resetServerEnvForTests } from "@/env";
import { canViewPhotos } from "@/photos/access";
import type { Gender } from "@/profile/options";
import { consumeRateLimit } from "@/rate-limit";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import {
  getVisibleProfile,
  isVisibleTo,
  listDiscover,
  OutsidePreferencesError,
  saveFilters,
  savePreferences,
  type Viewer,
} from "./data";
import type { DistanceKm } from "./options";

const adminUrl = process.env.TEST_DATABASE_URL;

// Dunedin. 0.01° of latitude is ~1.1 km.
const HOME = { lat: -45.87, lng: 170.5 };
const kmNorth = (km: number) => ({ lat: HOME.lat + km / 111.32, lng: HOME.lng });

type Spec = {
  name?: string;
  gender?: Gender;
  interestedIn?: Gender[];
  age?: number;
  at?: { lat: number; lng: number };
  ageMin?: number;
  ageMax?: number;
  maxDistanceKm?: DistanceKm;
  isDemo?: boolean;
  photo?: boolean;
  onboarded?: boolean;
  inactiveDays?: number;
  createdDaysAgo?: number;
  interests?: string[];
  showValues?: boolean;
};

describe.skipIf(!adminUrl)("discovery (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;
  const savedTesters = process.env.DEMO_TESTER_EMAILS;
  let slugIds: Map<string, number>;

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
    slugIds = new Map((await getDb().select().from(interests)).map((i) => [i.slug, i.id]));
  }, 60_000);

  afterEach(async () => {
    if (savedTesters === undefined) delete process.env.DEMO_TESTER_EMAILS;
    else process.env.DEMO_TESTER_EMAILS = savedTesters;
    await getDb().delete(users); // each test starts with nobody
  });

  afterAll(async () => {
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  function birthdateFor(age: number) {
    const d = new Date();
    return `${d.getUTCFullYear() - age - 1}-01-01`;
  }

  async function person(spec: Spec = {}): Promise<Viewer> {
    const id = randomUUID();
    const email = `${id}@example.com`;
    const at = spec.at ?? HOME;
    const db = getDb();
    await db.insert(users).values({ id, name: spec.name ?? "Person", email });
    await db.insert(profiles).values({
      userId: id,
      firstName: spec.name ?? "Person",
      birthdate: birthdateFor(spec.age ?? 30),
      gender: spec.gender ?? "woman",
      interestedIn: spec.interestedIn ?? ["man"],
      religion: "spiritual",
      politics: "moderate",
      showValuesOnProfile: spec.showValues ?? false,
      location: sql`ST_SetSRID(ST_MakePoint(${at.lng}, ${at.lat}), 4326)`,
      onboardingCompletedAt: spec.onboarded === false ? null : sql`now()`,
      ageMin: spec.ageMin ?? 18,
      ageMax: spec.ageMax ?? 100,
      maxDistanceKm: spec.maxDistanceKm ?? 50,
      lastActiveAt: sql`now() - make_interval(days => ${spec.inactiveDays ?? 0})`,
      createdAt: sql`now() - make_interval(days => ${spec.createdDaysAgo ?? 0})`,
      isDemo: spec.isDemo ?? false,
    });
    if (spec.photo !== false) {
      await db.insert(photos).values({ userId: id, position: 0, width: 900, height: 1200 });
    }
    if (spec.interests?.length) {
      await db
        .insert(profileInterests)
        .values(spec.interests.map((s) => ({ userId: id, interestId: slugIds.get(s)! })));
    }
    return { id, email };
  }

  const me = (spec: Spec = {}) => person({ gender: "man", interestedIn: ["woman"], ...spec });
  const ids = async (viewer: Viewer, sort: "common" | "nearest" | "newest" | "active" = "common") =>
    (await listDiscover(viewer, { sort, pages: 5 })).people.map((p) => p.userId);

  it("shows people only when each fits the other's gender preferences", async () => {
    const viewer = await me();
    const fits = await person({ gender: "woman", interestedIn: ["man"] });
    const likesEveryone = await person({
      gender: "woman",
      interestedIn: ["man", "woman", "nonbinary"],
    });
    const notIntoMen = await person({ gender: "woman", interestedIn: ["woman"] });
    const notMyPreference = await person({ gender: "man", interestedIn: ["man"] });

    const seen = await ids(viewer);
    expect(seen.sort()).toEqual([fits.id, likesEveryone.id].sort());
    expect(seen).not.toContain(notIntoMen.id);
    expect(seen).not.toContain(notMyPreference.id);
  });

  it("applies both people's age ranges", async () => {
    const viewer = await me({ age: 34, ageMin: 25, ageMax: 35 });
    const fits = await person({ age: 30, ageMin: 28, ageMax: 40 });
    const tooYoungForMe = await person({ age: 23 });
    const iAmTooOldForThem = await person({ age: 30, ageMin: 25, ageMax: 32 });

    expect(await ids(viewer)).toEqual([fits.id]);
    expect(await isVisibleTo(viewer, tooYoungForMe.id)).toBe(false);
    expect(await isVisibleTo(viewer, iAmTooOldForThem.id)).toBe(false);
  });

  it("uses the smaller of the two distance limits", async () => {
    const viewer = await me({ maxDistanceKm: 25 });
    const close = await person({ at: kmNorth(3) });
    const tooFarForMe = await person({ at: kmNorth(40) });
    const tooFarForThem = await person({ at: kmNorth(8), maxDistanceKm: 5 });

    expect(await ids(viewer)).toEqual([close.id]);
    expect(await isVisibleTo(viewer, tooFarForMe.id)).toBe(false);
    expect(await isVisibleTo(viewer, tooFarForThem.id)).toBe(false);
  });

  it("leaves out unfinished, photo-less and inactive profiles, and yourself", async () => {
    const viewer = await me();
    const active = await person();
    await person({ onboarded: false });
    await person({ photo: false });
    await person({ inactiveDays: 31 });
    const recentlyActive = await person({ inactiveDays: 29 });

    expect((await ids(viewer)).sort()).toEqual([active.id, recentlyActive.id].sort());
    expect(await isVisibleTo(viewer, viewer.id)).toBe(false);
  });

  it("shows nothing to someone who hasn't finished onboarding", async () => {
    const viewer = await me({ onboarded: false });
    await person();
    expect(await ids(viewer)).toEqual([]);
  });

  it("is always mutual: if I can see you, you can see me", async () => {
    const everyone = [
      await me({ age: 30, ageMin: 25, ageMax: 35 }),
      await me({ age: 40, at: kmNorth(30), maxDistanceKm: 50 }),
      await person({ age: 28, at: kmNorth(4), maxDistanceKm: 10 }),
      await person({ age: 38, ageMin: 35, ageMax: 45, at: kmNorth(20) }),
      await person({ gender: "nonbinary", interestedIn: ["man", "nonbinary"], age: 33 }),
      await person({ gender: "woman", interestedIn: ["woman", "man"], age: 45 }),
    ];
    for (const a of everyone) {
      for (const b of everyone) {
        if (a === b) continue;
        expect(await isVisibleTo(a, b.id)).toBe(await isVisibleTo(b, a.id));
      }
    }
  });

  it("hides demo profiles from everyone except listed testers", async () => {
    const viewer = await me();
    const real = await person();
    const demo = await person({ isDemo: true });

    delete process.env.DEMO_TESTER_EMAILS;
    expect(await ids(viewer)).toEqual([real.id]);
    expect(await isVisibleTo(viewer, demo.id)).toBe(false);
    expect(await canViewPhotos(viewer, demo.id)).toBe(false);

    process.env.DEMO_TESTER_EMAILS = viewer.email;
    expect((await ids(viewer)).sort()).toEqual([real.id, demo.id].sort());
    const listed = (await listDiscover(viewer, { sort: "common", pages: 1 })).people;
    expect(listed.find((p) => p.userId === demo.id)?.isDemo).toBe(true);
  });

  it("sorts by the viewer's choice, with no hidden score", async () => {
    const viewer = await me({ interests: ["hiking", "coffee", "jazz"] });
    const threeShared = await person({
      at: kmNorth(30),
      interests: ["hiking", "coffee", "jazz"],
      createdDaysAgo: 9,
      inactiveDays: 3,
    });
    const oneShared = await person({
      at: kmNorth(12),
      interests: ["coffee", "chess"],
      createdDaysAgo: 1,
      inactiveDays: 1,
    });
    const noneShared = await person({
      at: kmNorth(1),
      interests: ["chess"],
      createdDaysAgo: 5,
      inactiveDays: 0,
    });

    expect(await ids(viewer, "common")).toEqual([threeShared.id, oneShared.id, noneShared.id]);
    expect(await ids(viewer, "nearest")).toEqual([noneShared.id, oneShared.id, threeShared.id]);
    expect(await ids(viewer, "newest")).toEqual([oneShared.id, noneShared.id, threeShared.id]);
    expect(await ids(viewer, "active")).toEqual([noneShared.id, oneShared.id, threeShared.id]);

    const [first] = (await listDiscover(viewer, { sort: "common", pages: 1 })).people;
    expect(first.sharedInterests).toEqual(["Coffee", "Hiking", "Jazz"]);
  });

  it("only ever returns a coarse distance label, never coordinates or metres", async () => {
    const viewer = await me();
    await person({ at: kmNorth(13.3) });
    const result = await listDiscover(viewer, { sort: "nearest", pages: 1 });
    expect(result.total).toBe(1);
    const [p] = result.people;
    expect(p.distance).toBe("About 15 km");
    expect(Object.keys(p).sort()).toEqual(
      [
        "age",
        "distance",
        "firstName",
        "fitsTheirPreferences",
        "isDemo",
        "likedYou",
        "photoId",
        "relation",
        "sharedInterests",
        "userId",
        // A travel city's name (or null), never coordinates (ADR 0029).
        "visiting",
      ].sort(),
    );
  });

  it("shows a profile page only to people who can see that person", async () => {
    const viewer = await me({ interests: ["hiking", "coffee"] });
    const visible = await person({
      name: "Maya",
      interests: ["hiking", "jazz"],
      showValues: false,
    });
    const hidden = await person({ gender: "man" });

    const profile = await getVisibleProfile(viewer, visible.id);
    expect(profile?.firstName).toBe("Maya");
    expect(profile?.sharedInterests).toEqual(["Hiking"]);
    expect(profile?.interests).toEqual(["Hiking", "Jazz"]);
    // Values stay hidden unless their owner chose to show them.
    expect(profile?.lifestyle.religion).toBeNull();
    expect(profile?.lifestyle.politics).toBeNull();
    expect(await getVisibleProfile(viewer, hidden.id)).toBeNull();

    const shower = await person({ showValues: true });
    expect((await getVisibleProfile(viewer, shower.id))?.lifestyle.religion).toBe("spiritual");
  });

  it("lets people see each other's photos only while they can see each other", async () => {
    const viewer = await me({ maxDistanceKm: 50 });
    const other = await person({ at: kmNorth(20) });
    expect(await canViewPhotos(viewer, other.id)).toBe(true);
    expect(await canViewPhotos(other, viewer.id)).toBe(true);
    expect(await canViewPhotos(viewer, viewer.id)).toBe(true);

    // Narrowing your search hides people from you, but never hides you from them.
    await saveFilters(viewer.id, {
      genders: ["woman"],
      ageMin: 18,
      ageMax: 100,
      maxDistanceKm: 10,
    });
    expect(await canViewPhotos(viewer, other.id)).toBe(false);
    expect(await canViewPhotos(other, viewer.id)).toBe(true);
    // Your preferences decide who sees you: she now falls outside your distance.
    await savePreferences(viewer.id, {
      genders: ["woman"],
      ageMin: 18,
      ageMax: 100,
      maxDistanceKm: 10,
    });
    expect(await canViewPhotos(other, viewer.id)).toBe(false);
  });

  it("saves filters, and the database rejects distances that aren't a step", async () => {
    const viewer = await me();
    const nonbinary = await person({ gender: "nonbinary", interestedIn: ["man"] });
    expect(await ids(viewer)).toEqual([]);
    // A search can't reach outside your preferences: open to women only, you can't search
    // for everyone until you're open to everyone.
    const everyone = {
      genders: ["woman", "man", "nonbinary"],
      ageMin: 20,
      ageMax: 60,
      maxDistanceKm: 25,
    } as const;
    await expect(saveFilters(viewer.id, everyone)).rejects.toBeInstanceOf(OutsidePreferencesError);
    await savePreferences(viewer.id, everyone);
    expect(await ids(viewer)).toEqual([nonbinary.id]);

    await expect(
      getDb().update(profiles).set({ maxDistanceKm: 7 }).where(eq(profiles.userId, viewer.id)),
    ).rejects.toThrow();
    await expect(
      getDb()
        .update(profiles)
        .set({ ageMin: 50, ageMax: 40 })
        .where(eq(profiles.userId, viewer.id)),
    ).rejects.toThrow();
  });

  it("rate limits within a window, even under concurrent requests", async () => {
    const key = `test:${randomUUID()}`;
    const results = await Promise.all(
      Array.from({ length: 8 }, () => consumeRateLimit(key, 5, 60)),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
    expect(results.filter((r) => !r.allowed)).toHaveLength(3);
    const blocked = results.find((r) => !r.allowed)!;
    expect(blocked.retryAfterSeconds).toBeGreaterThan(55);
    expect(blocked.retryAfterSeconds).toBeLessThanOrEqual(60);
    // Once a window has passed, counting starts again.
    const short = `test:${randomUUID()}`;
    expect((await consumeRateLimit(short, 1, 0)).allowed).toBe(true);
    expect((await consumeRateLimit(short, 1, 0)).allowed).toBe(true);
  });
});
