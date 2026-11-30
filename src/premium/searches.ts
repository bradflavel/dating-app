import "server-only";
import { and, asc, count, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { profiles, savedSearches, searchAlerts, users } from "@/db/schema";
import { countNewSince, getFilters, saveFilters } from "@/discovery/data";
import { getFilterSettings, saveFilterSettings } from "@/discovery/filters";
import { FILTER_OPTIONS } from "@/discovery/filter-fields";
import { filterSettingsSchema, filtersSchema } from "@/discovery/validation";
import { notifySearchAlert } from "@/notify/events";
import { GENDER_VALUES, gendersLabel, type Gender } from "@/profile/options";
import { gendersSchema } from "@/profile/validation";
import { hasPremium } from "./data";
import { premiumActive } from "./sql";

/**
 * Saved searches and new-people alerts (Premium, ADR 0030).
 *
 * - A saved search is a named copy of your search (ADR 0037), never your preferences. Using one saves those
 *   filters back through the same code the filters page uses, so every filtering rule
 *   (ADR 0021) is checked again: anything you can no longer filter on is left out.
 * - Alerts look at the search you're using, because that's what decides who you see. Once a day, new people who fit it and finished joining since the last
 *   look are counted, and you're told how many. Nobody is named in the notification.
 */

export const MAX_SAVED_SEARCHES = 5;

export class SearchError extends Error {}

const premiumOnly = () => new SearchError("Saved searches come with Premium.");

const nameSchema = z
  .string()
  .trim()
  .min(1, "Give the search a name.")
  .max(40, "Keep the name under 40 characters.");

/** Searches saved before ADR 0038 kept a single "Show me" choice instead of genders. */
const LEGACY_SHOW_ME: Record<string, Gender[]> = {
  women: ["woman"],
  men: ["man"],
  everyone: [...GENDER_VALUES],
};

function withGenders(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || "genders" in raw || !("showMe" in raw)) return raw;
  const { showMe, ...rest } = raw as Record<string, unknown>;
  return { ...rest, genders: LEGACY_SHOW_ME[String(showMe)] };
}

/** What a stored search must look like to be used; anything else is ignored. */
const storedSchema = z.preprocess(
  withGenders,
  z.object({
    genders: gendersSchema,
    ageMin: z.number().int(),
    ageMax: z.number().int(),
    maxDistanceKm: z.number().int(),
    // Searches saved before ADR 0037 respected everyone's preferences.
    respectPreferences: z.boolean().default(true),
    hideLiked: z.boolean(),
    showPassed: z.boolean(),
    settings: filterSettingsSchema,
  }),
);

/** The same filters always give the same key, whatever order they were saved in. */
function filtersKey(f: z.infer<typeof storedSchema>): string {
  const settings = f.settings
    .filter((s) => s.values.length > 0)
    .map((s) => ({ ...s, values: [...new Set(s.values)].sort() }))
    .sort((a, b) => a.field.localeCompare(b.field));
  return JSON.stringify([
    f.genders,
    f.ageMin,
    f.ageMax,
    f.maxDistanceKm,
    f.respectPreferences,
    f.hideLiked,
    f.showPassed,
    settings,
  ]);
}

/** Someone's saved searches. `inUse` marks the ones that match the filters Discover uses now. */
export async function listSavedSearches(userId: string) {
  const [rows, current] = await Promise.all([
    getDb()
      .select({ id: savedSearches.id, name: savedSearches.name, filters: savedSearches.filters })
      .from(savedSearches)
      .where(eq(savedSearches.userId, userId))
      .orderBy(asc(savedSearches.createdAt)),
    currentFilters(userId),
  ]);
  const parsedCurrent = current ? storedSchema.safeParse(current) : null;
  const currentKey = parsedCurrent?.success ? filtersKey(parsedCurrent.data) : null;
  return rows.map((r) => {
    const f = storedSchema.safeParse(r.filters);
    return {
      id: r.id,
      name: r.name,
      summary: f.success ? summary(f.data) : "Can't be used any more",
      inUse: f.success && filtersKey(f.data) === currentKey,
    };
  });
}

/** The filters Discover uses now, in the same shape a saved search keeps them. */
async function currentFilters(userId: string) {
  const [filters, { settings }] = await Promise.all([
    getFilters(userId),
    getFilterSettings(userId),
  ]);
  if (!filters) return null;
  return {
    genders: filters.interestedIn,
    ageMin: filters.ageMin,
    ageMax: filters.ageMax,
    maxDistanceKm: filters.maxDistanceKm,
    respectPreferences: filters.respectPreferences,
    hideLiked: filters.hideLiked,
    showPassed: filters.showPassed,
    settings: Object.values(settings).filter((s) => s !== undefined),
  };
}

function summary(f: z.infer<typeof storedSchema>): string {
  const more = f.settings.filter((s) => s.values.length > 0).length;
  return [
    `${gendersLabel(f.genders)} ${f.ageMin}–${f.ageMax}`,
    `≤\u00a0${f.maxDistanceKm}\u00a0km`,
    !f.respectPreferences && "beyond their preferences",
    more > 0 && `+${more} filters`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Saves the filters you're using now under a name. */
export async function saveCurrentSearch(userId: string, rawName: string): Promise<void> {
  if (!(await hasPremium(userId))) throw premiumOnly();
  const name = nameSchema.safeParse(rawName);
  if (!name.success) throw new SearchError(name.error.issues[0].message);

  const snapshot = await currentFilters(userId);
  if (!snapshot) throw new SearchError("Set up your profile first.");

  await getDb().transaction(async (tx) => {
    // One at a time per person, so the limit can't be raced past.
    await tx
      .select({ id: profiles.userId })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    const [{ n }] = await tx
      .select({ n: count() })
      .from(savedSearches)
      .where(eq(savedSearches.userId, userId));
    const [existing] = await tx
      .select({ id: savedSearches.id })
      .from(savedSearches)
      .where(and(eq(savedSearches.userId, userId), eq(savedSearches.name, name.data)));
    if (existing) {
      // Saving under an existing name updates that search.
      await tx
        .update(savedSearches)
        .set({ filters: snapshot })
        .where(eq(savedSearches.id, existing.id));
      return;
    }
    if (n >= MAX_SAVED_SEARCHES) {
      throw new SearchError(`You can keep up to ${MAX_SAVED_SEARCHES} searches. Delete one first.`);
    }
    await tx.insert(savedSearches).values({ userId, name: name.data, filters: snapshot });
  });
}

/**
 * Switches Discover to a saved search. Returns how many of its filters were left out
 * because they're no longer allowed (an answer changed, or an interest was removed).
 */
export async function useSavedSearch(
  userId: string,
  searchId: string,
): Promise<{ skipped: number }> {
  if (!(await hasPremium(userId))) throw premiumOnly();
  const [row] = await getDb()
    .select({ filters: savedSearches.filters })
    .from(savedSearches)
    .where(and(eq(savedSearches.id, searchId), eq(savedSearches.userId, userId)));
  if (!row) throw new SearchError("That search doesn't exist any more.");
  const stored = storedSchema.safeParse(row.filters);
  const basics = stored.success ? filtersSchema.safeParse(stored.data) : null;
  if (!stored.success || !basics?.success) {
    throw new SearchError("That search can't be used any more. Delete it and save a new one.");
  }

  // Keep only what the person may filter on today (the same rules as the filters page).
  const { canFilter, myInterests } = await getFilterSettings(userId);
  const mine = new Set(myInterests.map((i) => i.value));
  const allowed = stored.data.settings.flatMap((s) => {
    if (!canFilter[s.field]) return [];
    const options =
      s.field === "interests" ? mine : new Set(FILTER_OPTIONS[s.field].map((o) => o.value));
    const values = s.values.filter((value) => options.has(value));
    return values.length > 0 ? [{ ...s, values }] : [];
  });
  const skipped = stored.data.settings.filter((s) => s.values.length > 0).length - allowed.length;

  await saveFilterSettings(userId, allowed);
  // A "Show me" you're no longer open to falls back to your preferences (ADR 0037).
  await saveFilters(userId, basics.data, { clamp: true });
  return { skipped };
}

export async function deleteSavedSearch(userId: string, searchId: string): Promise<void> {
  await getDb()
    .delete(savedSearches)
    .where(and(eq(savedSearches.id, searchId), eq(savedSearches.userId, userId)));
}

export async function alertsOn(userId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: searchAlerts.userId })
    .from(searchAlerts)
    .where(eq(searchAlerts.userId, userId));
  return Boolean(row);
}

/** Turning alerts on starts counting from now; nobody who joined earlier counts as new. */
export async function setAlerts(userId: string, on: boolean): Promise<void> {
  if (!on) {
    await getDb().delete(searchAlerts).where(eq(searchAlerts.userId, userId));
    return;
  }
  if (!(await hasPremium(userId))) throw premiumOnly();
  await getDb().insert(searchAlerts).values({ userId }).onConflictDoNothing();
}

/**
 * Checks one person's alert: counts new people since the last look, moves the last look
 * to now, and tells them if there's anyone. Returns how many were new.
 */
export async function checkAlert(userId: string, email: string): Promise<number> {
  // Claim this look first, so two runs at once can't both send it.
  const claimed = await getDb().execute<{ since: Date }>(sql`
    update ${searchAlerts} sa set last_checked_at = now()
    from (select user_id, last_checked_at from ${searchAlerts} where user_id = ${userId} for update) old
    where sa.user_id = old.user_id
    returning old.last_checked_at as since`);
  const since = claimed.rows[0]?.since;
  if (!since) return 0;
  const fresh = await countNewSince({ id: userId, email }, new Date(since));
  if (fresh > 0) await notifySearchAlert(userId, fresh);
  return fresh;
}

/** The daily job: every Premium member with alerts on. Alerts pause while Premium has lapsed. */
export async function sendSearchAlerts(): Promise<number> {
  const due = await getDb()
    .select({ userId: searchAlerts.userId, email: users.email })
    .from(searchAlerts)
    .innerJoin(users, eq(users.id, searchAlerts.userId))
    .where(premiumActive(searchAlerts.userId));
  let told = 0;
  for (const person of due) {
    if ((await checkAlert(person.userId, person.email)) > 0) told += 1;
  }
  return told;
}
