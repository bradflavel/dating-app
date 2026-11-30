// @vitest-environment node
import { randomUUID } from "node:crypto";
import { asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db/client";
import { consents, interests, photos, profileInterests, profiles, users } from "@/db/schema";
import { resetServerEnvForTests } from "@/env";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import {
  BirthdateLockedError,
  birthdayChange,
  coarsen,
  getProfile,
  hasValuesConsent,
  listInterests,
  nextOnboardingStep,
  ProfileNotStartedError,
  saveAbout,
  saveInterests,
  saveLifestyle,
  saveLocation,
  storedPosition,
  UnknownInterestError,
} from "./data";
import type { AboutInput, LifestyleInput } from "./validation";

const adminUrl = process.env.TEST_DATABASE_URL;

const blankLifestyle: LifestyleInput = {
  personality: null,
  drinking: null,
  smoking: null,
  kids: null,
  bodyType: null,
  heightCm: null,
  religion: null,
  politics: null,
  valuesConsent: false,
  showValuesOnProfile: false,
};

describe.skipIf(!adminUrl)("profile data (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
  }, 60_000);

  afterAll(async () => {
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  async function newUser(): Promise<string> {
    const id = randomUUID();
    await getDb()
      .insert(users)
      .values({ id, name: "Test User", email: `${id}@example.com` });
    return id;
  }

  async function startProfile(userId: string) {
    await saveAbout(userId, {
      firstName: "Alex",
      birthdate: "1996-06-12",
      gender: "man",
      openTo: ["woman"],
    });
  }

  async function firstInterestIds(n: number) {
    return (await listInterests()).slice(0, n).map((i) => i.id);
  }

  it("seeds the interests catalogue", async () => {
    const all = await listInterests();
    expect(all.length).toBeGreaterThanOrEqual(120);
    expect(all.map((i) => i.slug)).toContain("hiking");
  });

  it("walks through onboarding step by step", async () => {
    const userId = await newUser();
    expect(await nextOnboardingStep(userId)).toBe("about");

    await startProfile(userId);
    expect(await nextOnboardingStep(userId)).toBe("photos");

    // Photo uploads are covered in src/photos; here only the row matters.
    await getDb().insert(photos).values({ userId, position: 0, width: 800, height: 1000 });
    expect(await nextOnboardingStep(userId)).toBe("interests");

    await saveInterests(userId, await firstInterestIds(3));
    expect(await nextOnboardingStep(userId)).toBe("lifestyle");

    await saveLifestyle(userId, blankLifestyle);
    expect(await nextOnboardingStep(userId)).toBe("location");

    await saveLocation(userId, { latitude: -45.8788, longitude: 170.5028 });
    expect(await nextOnboardingStep(userId)).toBeNull();
    expect((await getProfile(userId))?.onboardingCompletedAt).toBeInstanceOf(Date);
  });

  it("maps 'show me' to the genders someone wants to see, and can be edited", async () => {
    const userId = await newUser();
    await startProfile(userId);
    expect((await getProfile(userId))?.interestedIn).toEqual(["woman"]);

    await saveAbout(userId, {
      firstName: "Alex",
      birthdate: "1996-06-12",
      gender: "man",
      openTo: ["woman", "man", "nonbinary"],
    });
    expect((await getProfile(userId))?.interestedIn).toEqual(["woman", "man", "nonbinary"]);
  });

  describe("birthdays", () => {
    const about = (birthdate: string): AboutInput => ({
      firstName: "Alex",
      birthdate,
      gender: "man",
      openTo: ["woman"],
    });
    const finishedDaysAgo = (userId: string, days: number) =>
      getDb()
        .update(profiles)
        .set({ onboardingCompletedAt: sql`now() - make_interval(days => ${days})` })
        .where(eq(profiles.userId, userId));

    it("can be changed freely while signing up", async () => {
      const userId = await newUser();
      await startProfile(userId);
      await saveAbout(userId, about("1995-01-01"));
      await saveAbout(userId, about("1994-01-01"));
      expect((await getProfile(userId))?.birthdate).toBe("1994-01-01");
    });

    it("can be corrected once in the first week, then never again", async () => {
      const userId = await newUser();
      await startProfile(userId);
      await finishedDaysAgo(userId, 2);
      await saveAbout(userId, about("1996-06-21"));
      expect((await getProfile(userId))?.birthdate).toBe("1996-06-21");
      await expect(saveAbout(userId, about("1990-01-01"))).rejects.toBeInstanceOf(
        BirthdateLockedError,
      );
      // Other edits still work while the birthday stays the same.
      await saveAbout(userId, { ...about("1996-06-21"), firstName: "Al" });
      expect((await getProfile(userId))?.firstName).toBe("Al");
    });

    it("is locked after the first week", async () => {
      const userId = await newUser();
      await startProfile(userId);
      await finishedDaysAgo(userId, 8);
      await expect(saveAbout(userId, about("1990-01-01"))).rejects.toBeInstanceOf(
        BirthdateLockedError,
      );
      expect((await getProfile(userId))?.birthdate).toBe("1996-06-12");
    });

    it("says until when it can still be corrected", () => {
      const joined = new Date("2026-11-20T00:00:00Z");
      const p = { onboardingCompletedAt: joined, birthdateChangedAt: null };
      expect(birthdayChange(p, new Date("2026-11-22T00:00:00Z"))).toEqual({
        allowed: true,
        until: new Date("2026-11-27T00:00:00Z"),
      });
      expect(birthdayChange(p, new Date("2026-11-28T00:00:00Z")).allowed).toBe(false);
      expect(birthdayChange({ ...p, birthdateChangedAt: joined }).allowed).toBe(false);
    });
  });

  it("saves a bio, keeps it when left out, and the database caps its length", async () => {
    const userId = await newUser();
    await startProfile(userId);
    const about: AboutInput = {
      firstName: "Alex",
      birthdate: "1995-01-01",
      gender: "man",
      openTo: ["woman"],
    };
    await saveAbout(userId, { ...about, bio: "Walks and dumplings." });
    await saveAbout(userId, about);
    expect((await getProfile(userId))?.bio).toBe("Walks and dumplings.");
    await saveAbout(userId, { ...about, bio: "" });
    expect((await getProfile(userId))?.bio).toBe("");
    await expect(
      getDb()
        .update(profiles)
        .set({ bio: "a".repeat(501) })
        .where(eq(profiles.userId, userId)),
    ).rejects.toThrow();
  });

  it("replaces interests rather than appending, and rejects unknown ones", async () => {
    const userId = await newUser();
    await startProfile(userId);
    const ids = await firstInterestIds(5);

    await saveInterests(userId, ids.slice(0, 3));
    await saveInterests(userId, ids.slice(2, 5));
    expect((await getProfile(userId))?.interestIds.sort()).toEqual(ids.slice(2, 5).sort());

    await expect(saveInterests(userId, [...ids.slice(0, 2), 999_999])).rejects.toBeInstanceOf(
      UnknownInterestError,
    );
    // The failed save changed nothing.
    expect((await getProfile(userId))?.interestIds.sort()).toEqual(ids.slice(2, 5).sort());
  });

  it("refuses later steps before the profile is started", async () => {
    const userId = await newUser();
    await expect(saveInterests(userId, await firstInterestIds(3))).rejects.toBeInstanceOf(
      ProfileNotStartedError,
    );
    await expect(saveLifestyle(userId, blankLifestyle)).rejects.toBeInstanceOf(
      ProfileNotStartedError,
    );
    await expect(saveLocation(userId, { latitude: 0, longitude: 0 })).rejects.toBeInstanceOf(
      ProfileNotStartedError,
    );
  });

  describe("religion and politics (special category data)", () => {
    it("are never stored without consent, even if submitted", async () => {
      const userId = await newUser();
      await startProfile(userId);
      // Bypasses schema validation on purpose: the data layer must still refuse.
      await saveLifestyle(userId, {
        ...blankLifestyle,
        religion: "spiritual",
        politics: "moderate",
        showValuesOnProfile: true,
      });
      const p = await getProfile(userId);
      expect([p?.religion, p?.politics, p?.showValuesOnProfile]).toEqual([null, null, false]);
      expect(await hasValuesConsent(userId)).toBe(false);
    });

    it("are stored with consent, and the consent is logged with its policy version", async () => {
      const userId = await newUser();
      await startProfile(userId);
      await saveLifestyle(userId, {
        ...blankLifestyle,
        religion: "spiritual",
        politics: "moderate",
        valuesConsent: true,
        showValuesOnProfile: true,
      });
      const p = await getProfile(userId);
      expect([p?.religion, p?.politics, p?.showValuesOnProfile]).toEqual([
        "spiritual",
        "moderate",
        true,
      ]);
      const log = await getDb().select().from(consents).where(eq(consents.userId, userId));
      expect(log).toHaveLength(1);
      expect(log[0]).toMatchObject({ kind: "sensitive_values", granted: true });
      expect(log[0].policyVersion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it("are erased when consent is withdrawn, and the withdrawal is logged", async () => {
      const userId = await newUser();
      await startProfile(userId);
      const withValues = { ...blankLifestyle, religion: "jewish" as const, valuesConsent: true };
      await saveLifestyle(userId, withValues);
      await saveLifestyle(userId, withValues); // no change of mind: no new log entry
      await saveLifestyle(userId, { ...withValues, valuesConsent: false });

      expect((await getProfile(userId))?.religion).toBeNull();
      expect(await hasValuesConsent(userId)).toBe(false);
      const log = await getDb()
        .select({ granted: consents.granted })
        .from(consents)
        .where(eq(consents.userId, userId))
        .orderBy(asc(consents.id));
      expect(log.map((l) => l.granted)).toEqual([true, false]);
    });
  });

  describe("location (ADR 0018)", () => {
    it("coarsens to 2 decimal places", () => {
      expect(coarsen(-45.87884)).toBe(-45.88);
      expect(coarsen(170.50281)).toBe(170.5);
    });

    it("stores only the shifted, coarse position, as a WGS 84 point (ADR 0031)", async () => {
      const userId = await newUser();
      await startProfile(userId);
      await saveLocation(userId, { latitude: -45.878841, longitude: 170.502812 });
      const expected = storedPosition(userId, -45.878841, 170.502812);
      const { rows } = await getDb().execute<{ lat: number; lng: number; srid: number }>(
        sql`select ST_Y(location) as lat, ST_X(location) as lng, ST_SRID(location) as srid
            from profiles where user_id = ${userId}`,
      );
      expect(rows[0]).toEqual({ lat: expected.lat, lng: expected.lng, srid: 4326 });
    });
  });

  it("enforces ranges in the database too, not just in validation", async () => {
    const userId = await newUser();
    await startProfile(userId);
    await expect(
      getDb().update(profiles).set({ heightCm: 400 }).where(eq(profiles.userId, userId)),
    ).rejects.toThrow();
    await expect(
      getDb().update(profiles).set({ interestedIn: [] }).where(eq(profiles.userId, userId)),
    ).rejects.toThrow();
  });

  it("deleting a user deletes their profile, interests and consent log", async () => {
    const userId = await newUser();
    await startProfile(userId);
    await saveInterests(userId, await firstInterestIds(3));
    await saveLifestyle(userId, { ...blankLifestyle, religion: "other", valuesConsent: true });

    await getDb().delete(users).where(eq(users.id, userId));

    expect(await getProfile(userId)).toBeNull();
    const leftovers = await Promise.all([
      getDb().select().from(profileInterests).where(eq(profileInterests.userId, userId)),
      getDb().select().from(consents).where(eq(consents.userId, userId)),
    ]);
    expect(leftovers.map((rows) => rows.length)).toEqual([0, 0]);
    // The shared catalogue is untouched.
    expect((await getDb().select().from(interests)).length).toBeGreaterThanOrEqual(120);
  });
});
