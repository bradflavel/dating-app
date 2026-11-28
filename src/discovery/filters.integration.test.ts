// @vitest-environment node
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db/client";
import {
  discoveryFilters,
  interests,
  photos,
  profileInterests,
  profiles,
  users,
} from "@/db/schema";
import { resetServerEnvForTests } from "@/env";
import { saveInterests, saveLifestyle } from "@/profile/data";
import { personalityType, type Gender } from "@/profile/options";
import type { LifestyleInput } from "@/profile/validation";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import { getVisibleProfile, isVisibleTo, listDiscover, type Viewer } from "./data";
import type { FilterSetting } from "./filter-fields";
import { FilterNotAllowedError, getFilterSettings, saveFilterSettings } from "./filters";

const adminUrl = process.env.TEST_DATABASE_URL;

type Answers = Partial<{
  personality: number;
  drinking: "never" | "socially" | "often" | "prefer_not_to_say";
  smoking: "never" | "sometimes" | "regularly";
  kids: "wants" | "open" | "doesnt_want" | "has_kids";
  religion: "christian" | "spiritual" | "not_religious";
  showValues: boolean;
}>;

describe.skipIf(!adminUrl)("deeper filters (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;
  let slugIds: Map<string, number>;

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
    slugIds = new Map((await getDb().select().from(interests)).map((i) => [i.slug, i.id]));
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

  async function person(
    gender: Gender,
    answers: Answers = {},
    interestSlugs: string[] = ["hiking"],
  ): Promise<Viewer> {
    const id = randomUUID();
    const email = `${id}@example.com`;
    const db = getDb();
    await db.insert(users).values({ id, name: "P", email });
    await db.insert(profiles).values({
      userId: id,
      firstName: "P",
      birthdate: "1994-01-01",
      gender,
      interestedIn: [gender === "man" ? "woman" : "man"],
      personality: answers.personality ?? null,
      drinking: answers.drinking ?? null,
      smoking: answers.smoking ?? null,
      kids: answers.kids ?? null,
      religion: answers.religion ?? null,
      showValuesOnProfile: answers.showValues ?? false,
      location: sql`ST_SetSRID(ST_MakePoint(170.5, -45.87), 4326)`,
      onboardingCompletedAt: sql`now()`,
    });
    await db.insert(photos).values({ userId: id, position: 0, width: 900, height: 1200 });
    await db
      .insert(profileInterests)
      .values(interestSlugs.map((s) => ({ userId: id, interestId: slugIds.get(s)! })));
    return { id, email };
  }

  const ids = async (viewer: Viewer) =>
    (await listDiscover(viewer, { sort: "common", pages: 5 })).people.map((p) => p.userId);
  const set = (field: FilterSetting["field"], values: string[], dealbreaker = false) => ({
    field,
    values,
    dealbreaker,
  });

  it("a dealbreaker hides people who don't match, including people who didn't answer", async () => {
    const me = await person("man", { smoking: "never" });
    const nonSmoker = await person("woman", { smoking: "never" });
    const smoker = await person("woman", { smoking: "regularly" });
    const unanswered = await person("woman");

    await saveFilterSettings(me.id, [set("smoking", ["never"], true)]);
    expect(await ids(me)).toEqual([nonSmoker.id]);
    expect(await isVisibleTo(me, smoker.id)).toBe(false);
    expect(await isVisibleTo(me, unanswered.id)).toBe(false);
  });

  it("dealbreakers work both ways: people who don't match don't see you either", async () => {
    const me = await person("man", { smoking: "never" });
    const smoker = await person("woman", { smoking: "regularly" });
    expect(await isVisibleTo(smoker, me.id)).toBe(true);

    await saveFilterSettings(me.id, [set("smoking", ["never"], true)]);
    expect(await isVisibleTo(smoker, me.id)).toBe(false);
    expect(await isVisibleTo(me, smoker.id)).toBe(false);
  });

  it("without dealbreaker, a filter only sorts people who match first", async () => {
    const me = await person("man", { kids: "wants", drinking: "socially" });
    const neither = await person("woman", { kids: "doesnt_want", drinking: "often" });
    const one = await person("woman", { kids: "wants", drinking: "often" });
    const both = await person("woman", { kids: "wants", drinking: "socially" });

    await saveFilterSettings(me.id, [
      set("kids", ["wants", "open"]),
      set("drinking", ["socially"]),
    ]);
    // Everyone shares the same single interest, so preferences decide the order.
    expect(await ids(me)).toEqual([both.id, one.id, neither.id]);
  });

  it("an interests dealbreaker needs at least one of the chosen interests", async () => {
    const me = await person("man", {}, ["hiking", "jazz", "chess"]);
    const jazz = await person("woman", {}, ["jazz", "cooking"]);
    const none = await person("woman", {}, ["cooking"]);
    const id = (s: string) => String(slugIds.get(s));

    await saveFilterSettings(me.id, [set("interests", [id("jazz"), id("chess")], true)]);
    expect(await ids(me)).toEqual([jazz.id]);
    expect(await isVisibleTo(me, none.id)).toBe(false);
  });

  it("uses the same personality bands in the database as everywhere else", async () => {
    const me = await person("man", { personality: 50 });
    await saveFilterSettings(me.id, [set("personality", ["introvert"], true)]);
    for (const score of [0, 34, 35, 50, 65, 66, 100]) {
      const other = await person("woman", { personality: score });
      expect(await isVisibleTo(me, other.id)).toBe(personalityType(score) === "introvert");
    }
  });

  it("only lets people filter on what they've answered themselves", async () => {
    const me = await person("man", { drinking: "prefer_not_to_say" }, ["hiking"]);
    await expect(saveFilterSettings(me.id, [set("drinking", ["never"])])).rejects.toBeInstanceOf(
      FilterNotAllowedError,
    );
    await expect(
      saveFilterSettings(me.id, [set("religion", ["christian"])]),
    ).rejects.toBeInstanceOf(FilterNotAllowedError);
    // Interests can only come from your own.
    await expect(
      saveFilterSettings(me.id, [set("interests", [String(slugIds.get("chess"))])]),
    ).rejects.toBeInstanceOf(FilterNotAllowedError);
    // Unknown answers are refused too.
    const smoker = await person("man", { smoking: "sometimes" });
    await expect(saveFilterSettings(smoker.id, [set("smoking", ["daily"])])).rejects.toBeInstanceOf(
      FilterNotAllowedError,
    );
    expect(await getDb().select().from(discoveryFilters)).toEqual([]);
  });

  it("removes filters when someone clears an answer or withdraws consent", async () => {
    const me = await person("man", { drinking: "socially", religion: "spiritual" });
    // Consent is required to hold a religion answer; record it the normal way.
    const lifestyle = (over: Partial<LifestyleInput>): LifestyleInput => ({
      personality: null,
      drinking: "socially",
      smoking: null,
      kids: null,
      bodyType: null,
      heightCm: null,
      religion: "spiritual",
      politics: null,
      valuesConsent: true,
      // Filtering on religion needs your own to be shown (ADR 0031).
      showValuesOnProfile: true,
      ...over,
    });
    await saveLifestyle(me.id, lifestyle({}));
    await saveFilterSettings(me.id, [
      set("drinking", ["never"]),
      set("religion", ["spiritual"], true),
    ]);
    expect((await getFilterSettings(me.id)).settings.religion?.dealbreaker).toBe(true);

    // Hiding your values again removes your filters on other people's.
    await saveLifestyle(me.id, lifestyle({ showValuesOnProfile: false }));
    let fields = (await getDb().select().from(discoveryFilters)).map((f) => f.field);
    expect(fields).toEqual(["drinking"]);

    await saveLifestyle(me.id, lifestyle({ religion: null, valuesConsent: false }));
    fields = (await getDb().select().from(discoveryFilters)).map((f) => f.field);
    expect(fields).toEqual(["drinking"]);

    await saveLifestyle(me.id, lifestyle({ drinking: null, religion: null, valuesConsent: false }));
    fields = (await getDb().select().from(discoveryFilters)).map((f) => f.field);
    expect(fields).toEqual([]);
  });

  it("trims an interests filter when someone drops an interest", async () => {
    const me = await person("man", {}, ["hiking", "jazz", "chess"]);
    const id = (s: string) => String(slugIds.get(s));
    await saveFilterSettings(me.id, [set("interests", [id("jazz"), id("chess")])]);

    await saveInterests(me.id, [
      slugIds.get("hiking")!,
      slugIds.get("jazz")!,
      slugIds.get("coffee")!,
    ]);
    let [row] = await getDb()
      .select()
      .from(discoveryFilters)
      .where(eq(discoveryFilters.userId, me.id));
    expect(row.values).toEqual([id("jazz")]);

    await saveInterests(me.id, [
      slugIds.get("hiking")!,
      slugIds.get("coffee")!,
      slugIds.get("tea")!,
    ]);
    [row] = await getDb().select().from(discoveryFilters).where(eq(discoveryFilters.userId, me.id));
    expect(row).toBeUndefined();
  });

  it("explains matches on the profile, without naming hidden religion or politics", async () => {
    const me = await person("man", {
      smoking: "never",
      kids: "wants",
      religion: "spiritual",
      showValues: true,
    });
    const hides = await person("woman", { smoking: "never", kids: "wants", religion: "spiritual" });
    const shows = await person("woman", {
      smoking: "never",
      religion: "spiritual",
      showValues: true,
    });
    await saveFilterSettings(me.id, [
      set("smoking", ["never"]),
      set("kids", ["wants"]),
      set("religion", ["spiritual"]),
    ]);

    expect((await getVisibleProfile(me, hides.id))?.matchesYourFilters).toEqual([
      "Never smokes",
      "Wants kids",
    ]);
    expect((await getVisibleProfile(me, shows.id))?.matchesYourFilters).toContain("Spiritual");
  });

  it("never matches a hidden religion, and only lets people who show theirs filter on it", async () => {
    const hider = await person("man", { religion: "spiritual" });
    await expect(
      saveFilterSettings(hider.id, [set("religion", ["spiritual"], true)]),
    ).rejects.toBeInstanceOf(FilterNotAllowedError);

    const seeker = await person("man", { religion: "spiritual", showValues: true });
    const hidden = await person("woman", { religion: "spiritual" });
    const shown = await person("woman", { religion: "spiritual", showValues: true });
    await saveFilterSettings(seeker.id, [set("religion", ["spiritual"], true)]);
    // A dealbreaker only ever finds people who show the answer, so it reveals nothing hidden.
    expect(await isVisibleTo(seeker, hidden.id)).toBe(false);
    expect(await isVisibleTo(seeker, shown.id)).toBe(true);
  });

  it("stays mutual for every pair once filters are involved", async () => {
    const everyone = [
      await person("man", { smoking: "never", kids: "wants", personality: 20 }),
      await person("man", { smoking: "sometimes", kids: "open", personality: 80 }),
      await person("woman", { smoking: "never", kids: "wants", personality: 50 }),
      await person("woman", { smoking: "regularly", kids: "doesnt_want", personality: 10 }),
    ];
    await saveFilterSettings(everyone[0].id, [set("smoking", ["never"], true)]);
    await saveFilterSettings(everyone[2].id, [set("personality", ["introvert", "ambivert"], true)]);
    await saveFilterSettings(everyone[3].id, [set("kids", ["open"], true)]);
    for (const a of everyone) {
      for (const b of everyone) {
        if (a !== b) expect(await isVisibleTo(a, b.id)).toBe(await isVisibleTo(b, a.id));
      }
    }
  });
});
