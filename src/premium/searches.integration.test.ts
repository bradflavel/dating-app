// @vitest-environment node
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db/client";
import {
  photos,
  premiumSubscriptions,
  profiles,
  savedSearches,
  searchAlerts,
  users,
} from "@/db/schema";
import { getFilters, saveFilters, type Viewer } from "@/discovery/data";
import { getFilterSettings, saveFilterSettings } from "@/discovery/filters";
import { resetServerEnvForTests } from "@/env";
import { saveLifestyle } from "@/profile/data";
import type { Gender } from "@/profile/options";
import { saveSubscription } from "@/push/data";
import { setPushSenderForTests } from "@/push/server";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import {
  alertsOn,
  checkAlert,
  deleteSavedSearch,
  listSavedSearches,
  MAX_SAVED_SEARCHES,
  saveCurrentSearch,
  SearchError,
  sendSearchAlerts,
  setAlerts,
  useSavedSearch,
} from "./searches";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("saved searches and alerts (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;
  let pushes: { endpoint: string; title: string }[] = [];

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
  }, 60_000);

  beforeEach(() => {
    pushes = [];
    setPushSenderForTests(async (subscription, payload) => {
      pushes.push({ endpoint: subscription.endpoint, title: JSON.parse(payload).title });
    });
  });

  afterEach(async () => {
    setPushSenderForTests(undefined);
    await getDb().delete(users);
  });

  afterAll(async () => {
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  async function person(gender: Gender, name: string): Promise<Viewer> {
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
        drinking: "socially",
        location: sql`ST_SetSRID(ST_MakePoint(170.5, -45.87), 4326)`,
        onboardingCompletedAt: sql`now()`,
      });
    await getDb().insert(photos).values({ userId: id, position: 0, width: 900, height: 1200 });
    return { id, email };
  }

  async function givePremium(userId: string, status = "active") {
    await getDb()
      .insert(premiumSubscriptions)
      .values({
        userId,
        stripeCustomerId: "cus_x",
        stripeSubscriptionId: `sub_${userId}`,
        status,
        currentPeriodEnd: new Date(Date.now() + 30 * 86400_000),
        cancelAtPeriodEnd: false,
        stripeCreatedAt: new Date(),
      })
      .onConflictDoUpdate({ target: premiumSubscriptions.userId, set: { status } });
  }

  const drinkingFilter = { field: "drinking" as const, values: ["never"], dealbreaker: true };

  it("saves your filters under a name and switches back to them", async () => {
    const alex = await person("man", "Alex");
    await saveFilters(alex.id, { genders: ["woman"], ageMin: 25, ageMax: 35, maxDistanceKm: 50 });
    await saveFilterSettings(alex.id, [drinkingFilter]);
    await expect(saveCurrentSearch(alex.id, "Weekends")).rejects.toBeInstanceOf(SearchError);

    await givePremium(alex.id);
    await saveCurrentSearch(alex.id, "Weekends");
    expect(await listSavedSearches(alex.id)).toMatchObject([
      { name: "Weekends", summary: "Women 25–35 · ≤\u00a050\u00a0km · +1 filters", inUse: true },
    ]);

    await saveFilters(alex.id, { genders: ["woman"], ageMin: 40, ageMax: 60, maxDistanceKm: 100 });
    await saveFilterSettings(alex.id, []);
    const [search] = await listSavedSearches(alex.id);
    expect(search.inUse).toBe(false);
    expect(await useSavedSearch(alex.id, search.id)).toEqual({ skipped: 0 });
    expect((await listSavedSearches(alex.id))[0].inUse).toBe(true);
    expect(await getFilters(alex.id)).toMatchObject({ ageMin: 25, ageMax: 35, maxDistanceKm: 50 });
    expect((await getFilterSettings(alex.id)).settings.drinking?.values).toEqual(["never"]);
  });

  it("still uses searches saved with the old single Show me choice", async () => {
    const alex = await person("man", "Alex");
    await givePremium(alex.id);
    await getDb()
      .update(profiles)
      .set({ interestedIn: ["woman", "man", "nonbinary"] })
      .where(eq(profiles.userId, alex.id));
    const legacy = {
      showMe: "women",
      ageMin: 30,
      ageMax: 40,
      maxDistanceKm: 50,
      hideLiked: false,
      showPassed: false,
      settings: [],
    };
    await getDb()
      .insert(savedSearches)
      .values({ userId: alex.id, name: "Old", filters: legacy as never });
    const [search] = await listSavedSearches(alex.id);
    expect(search.summary).toBe("Women 30–40 · ≤\u00a050\u00a0km");
    await useSavedSearch(alex.id, search.id);
    expect(await getFilters(alex.id)).toMatchObject({ interestedIn: ["woman"], ageMin: 30 });
  });

  it("re-checks the filtering rules when a saved search is used", async () => {
    const alex = await person("man", "Alex");
    await givePremium(alex.id);
    await saveFilterSettings(alex.id, [drinkingFilter]);
    await saveCurrentSearch(alex.id, "No drinkers");
    // Alex stops answering the drinking question, so he can't filter on it any more.
    await getDb().update(profiles).set({ drinking: null }).where(eq(profiles.userId, alex.id));
    const [search] = await listSavedSearches(alex.id);
    expect(await useSavedSearch(alex.id, search.id)).toEqual({ skipped: 1 });
    expect((await getFilterSettings(alex.id)).settings.drinking).toBeUndefined();
  });

  it("drops values preferences from saved searches when someone stops showing their values", async () => {
    const alex = await person("man", "Alex");
    await givePremium(alex.id);
    await getDb()
      .update(profiles)
      .set({ religion: "spiritual", showValuesOnProfile: true })
      .where(eq(profiles.userId, alex.id));
    await saveFilterSettings(alex.id, [
      drinkingFilter,
      { field: "religion", values: ["spiritual"], dealbreaker: false },
    ]);
    await saveCurrentSearch(alex.id, "Mine");
    await saveLifestyle(alex.id, {
      personality: null,
      drinking: "socially",
      smoking: null,
      kids: null,
      bodyType: null,
      heightCm: null,
      religion: null,
      politics: null,
      valuesConsent: false,
      showValuesOnProfile: false,
    });
    const [row] = await getDb().select({ filters: savedSearches.filters }).from(savedSearches);
    expect(row.filters.settings.map((s) => s.field)).toEqual(["drinking"]);
  });

  it("keeps up to five, updates by name, and only you can use or delete yours", async () => {
    const alex = await person("man", "Alex");
    const sam = await person("man", "Sam");
    await givePremium(alex.id);
    await givePremium(sam.id);
    for (let i = 1; i <= MAX_SAVED_SEARCHES; i++) await saveCurrentSearch(alex.id, `Search ${i}`);
    await expect(saveCurrentSearch(alex.id, "One more")).rejects.toThrow(/up to 5/);
    await saveCurrentSearch(alex.id, "Search 1");
    expect(await listSavedSearches(alex.id)).toHaveLength(MAX_SAVED_SEARCHES);

    const [first] = await listSavedSearches(alex.id);
    await expect(useSavedSearch(sam.id, first.id)).rejects.toBeInstanceOf(SearchError);
    await deleteSavedSearch(sam.id, first.id);
    expect(await listSavedSearches(alex.id)).toHaveLength(MAX_SAVED_SEARCHES);
    await deleteSavedSearch(alex.id, first.id);
    expect(await listSavedSearches(alex.id)).toHaveLength(MAX_SAVED_SEARCHES - 1);
  });

  it("alerts once about people who joined since the last look, and pauses without Premium", async () => {
    const alex = await person("man", "Alex");
    await saveSubscription(alex.id, {
      endpoint: `https://fcm.googleapis.com/fcm/send/${alex.id}`,
      keys: { p256dh: "BPub", auth: "auth" },
    });
    // Joined well before alerts were turned on, so never counts as new.
    const maya = await person("woman", "Maya");
    await getDb()
      .update(profiles)
      .set({ onboardingCompletedAt: sql`now() - interval '1 hour'` })
      .where(eq(profiles.userId, maya.id));
    await expect(setAlerts(alex.id, true)).rejects.toBeInstanceOf(SearchError);
    await givePremium(alex.id);
    await setAlerts(alex.id, true);
    expect(await alertsOn(alex.id)).toBe(true);
    await getDb()
      .update(searchAlerts)
      .set({ lastCheckedAt: sql`now() - interval '1 minute'` });

    await person("woman", "Isla");
    await person("woman", "Zoe");
    await person("man", "Ben"); // doesn't fit Alex's search
    expect(await checkAlert(alex.id, alex.email)).toBe(2);
    expect(pushes.map((p) => p.title)).toEqual(["2 new people fit your search"]);
    expect(await checkAlert(alex.id, alex.email)).toBe(0);

    await getDb()
      .update(searchAlerts)
      .set({ lastCheckedAt: sql`now() - interval '1 minute'` });
    await person("woman", "Ana");
    await givePremium(alex.id, "canceled");
    expect(await sendSearchAlerts()).toBe(0);
    await givePremium(alex.id);
    expect(await sendSearchAlerts()).toBe(1);

    await setAlerts(alex.id, false);
    expect(await alertsOn(alex.id)).toBe(false);
  });
});
