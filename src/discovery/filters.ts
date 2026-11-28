import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { getDb, type Tx } from "@/db/client";
import { discoveryFilters, interests, profileInterests, profiles } from "@/db/schema";
import { ProfileNotStartedError } from "@/profile/data";
import { FILTER_OPTIONS, type FilterField, type FilterSetting } from "./filter-fields";

/**
 * Saving and reading the deeper filters (ADR 0021). The rule enforced here: you can only
 * filter on something you've answered yourself, and for interests, only on your own
 * interests. Changing an answer later removes filters that no longer qualify
 * (`pruneFilters` in filter-sql.ts), which also means withdrawing consent removes religion and politics
 * filters.
 */

export class FilterNotAllowedError extends Error {
  constructor(public field: FilterField) {
    super(`Answer this on your own profile before filtering on it.`);
  }
}

const answered = (value: string | null) => value !== null && value !== "prefer_not_to_say";

async function ownAnswers(db: Tx | ReturnType<typeof getDb>, userId: string) {
  const [p] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  if (!p) throw new ProfileNotStartedError();
  const mine = await db
    .select({ id: interests.id, label: interests.label })
    .from(profileInterests)
    .innerJoin(interests, eq(interests.id, profileInterests.interestId))
    .where(eq(profileInterests.userId, userId))
    .orderBy(asc(interests.label));
  const canFilter: Record<FilterField, boolean> = {
    interests: mine.length > 0,
    personality: p.personality !== null,
    drinking: answered(p.drinking),
    smoking: answered(p.smoking),
    kids: answered(p.kids),
    body_type: answered(p.bodyType),
    // Only when shown on your profile (ADR 0031): hidden answers aren't used for matching.
    religion: p.showValuesOnProfile && answered(p.religion),
    politics: p.showValuesOnProfile && answered(p.politics),
  };
  return { canFilter, myInterests: mine.map((i) => ({ value: String(i.id), label: i.label })) };
}

export async function getFilterSettings(userId: string) {
  const db = getDb();
  const [{ canFilter, myInterests }, rows] = await Promise.all([
    ownAnswers(db, userId),
    db.select().from(discoveryFilters).where(eq(discoveryFilters.userId, userId)),
  ]);
  const settings = Object.fromEntries(
    rows
      .filter((r) => canFilter[r.field])
      .map((r) => [r.field, { field: r.field, values: r.values, dealbreaker: r.dealbreaker }]),
  ) as Partial<Record<FilterField, FilterSetting>>;
  return { settings, canFilter, myInterests };
}

/** Replaces someone's deeper filters. Empty `values` means that filter is off. */
export async function saveFilterSettings(userId: string, input: FilterSetting[]): Promise<void> {
  await getDb().transaction(async (tx) => {
    await tx
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    const { canFilter, myInterests } = await ownAnswers(tx, userId);
    const mine = new Set(myInterests.map((i) => i.value));

    const rows = input.filter((s) => s.values.length > 0);
    for (const s of rows) {
      if (!canFilter[s.field]) throw new FilterNotAllowedError(s.field);
      const allowed =
        s.field === "interests" ? mine : new Set(FILTER_OPTIONS[s.field].map((o) => o.value));
      if (!s.values.every((v) => allowed.has(v))) throw new FilterNotAllowedError(s.field);
    }

    await tx.delete(discoveryFilters).where(eq(discoveryFilters.userId, userId));
    if (rows.length > 0) {
      await tx.insert(discoveryFilters).values(
        rows.map((s) => ({
          userId,
          field: s.field,
          values: [...new Set(s.values)],
          dealbreaker: s.dealbreaker,
        })),
      );
    }
  });
}

/** How many deeper filters someone has on, for the Discover summary. */
export async function countFilterSettings(userId: string): Promise<number> {
  const [row] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(discoveryFilters)
    .where(eq(discoveryFilters.userId, userId));
  return row.n;
}
