import "server-only";
import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { profiles } from "@/db/schema";

/**
 * SQL for the deeper filters (ADR 0021). `f` is always a `discovery_filters` row and `p`
 * the profile being checked against it. Written once so Discover, profile pages and the
 * clean-up after someone changes an answer all agree.
 */
type ProfileColumns = Record<
  "userId" | "personality" | "drinking" | "smoking" | "kids" | "bodyType" | "religion" | "politics",
  SQLWrapper
>;

/** Personality bands, matching personalityType() in src/profile/options.ts. */
const personalityBand = (p: ProfileColumns) => sql`case
  when ${p.personality} is null then null
  when ${p.personality} < 35 then 'introvert'
  when ${p.personality} > 65 then 'extrovert'
  else 'ambivert' end`;

/** A profile's answer for the field in `f`, as text. Null if unanswered. */
export const answerFor = (p: ProfileColumns): SQL => sql`case f.field
  when 'personality' then ${personalityBand(p)}
  when 'drinking' then ${p.drinking}::text
  when 'smoking' then ${p.smoking}::text
  when 'kids' then ${p.kids}::text
  when 'body_type' then ${p.bodyType}::text
  when 'religion' then ${p.religion}::text
  when 'politics' then ${p.politics}::text
  end`;

/** Whether profile `p` matches filter `f`. Unanswered never matches. */
export const matchesFilter = (p: ProfileColumns): SQL => sql`coalesce(case
  when f.field = 'interests' then exists (
    select 1 from profile_interests pi
    where pi.user_id = ${p.userId} and pi.interest_id::text = any(f.values))
  else ${answerFor(p)} = any(f.values) end, false)`;

/** Every dealbreaker `owner` has set is met by `other`. */
export const meetsDealbreakers = (
  owner: ProfileColumns,
  other: ProfileColumns,
): SQL => sql`not exists (
  select 1 from discovery_filters f
  where f.user_id = ${owner.userId} and f.dealbreaker and not ${matchesFilter(other)})`;

/** How many of `owner`'s non-dealbreaker preferences `other` matches. */
export const preferencesMatched = (owner: ProfileColumns, other: ProfileColumns) => sql<number>`(
  select count(*)::int from discovery_filters f
  where f.user_id = ${owner.userId} and not f.dealbreaker and ${matchesFilter(other)})`;

/**
 * Removes filters someone no longer qualifies for, after they change their own answers.
 * Runs inside the transaction that saved the answers.
 */
export async function pruneFilters(tx: Tx, userId: string): Promise<void> {
  // A field they no longer answer (or have withdrawn consent for).
  await tx.execute(sql`
    delete from discovery_filters f using profiles
    where f.user_id = ${userId} and profiles.user_id = f.user_id and f.field <> 'interests'
      and coalesce(${answerFor(profiles)}, 'prefer_not_to_say') = 'prefer_not_to_say'`);
  // Interests they no longer have: drop the filter if none are left, otherwise trim it.
  await tx.execute(sql`
    delete from discovery_filters f
    where f.user_id = ${userId} and f.field = 'interests' and not exists (
      select 1 from profile_interests pi
      where pi.user_id = ${userId} and pi.interest_id::text = any(f.values))`);
  await tx.execute(sql`
    update discovery_filters f set values = array(
      select v from unnest(f.values) v
      where exists (select 1 from profile_interests pi
        where pi.user_id = ${userId} and pi.interest_id::text = v))
    where f.user_id = ${userId} and f.field = 'interests'`);
}
