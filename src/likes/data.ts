import "server-only";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { likes, matches, passes, photos, profiles } from "@/db/schema";
import {
  countLikesYou,
  isVisibleTo,
  listDiscover,
  type DiscoverPerson,
  type Viewer,
} from "@/discovery/data";
import { notifyMatch } from "@/notify/events";
import { hasPremium } from "@/premium/data";
import { DAILY_LIKES, LIKE_WINDOW_HOURS } from "./options";

/**
 * Likes, passes and matches (ADR 0022). The rules, all enforced here:
 *
 * - You can only like or pass someone you can currently see in Discover.
 * - Free likes are limited per rolling 24 hours; each like comes back 24 hours after it
 *   was used. Premium has no daily limit (ADR 0013, ADR 0028). The count is taken under
 *   a lock on both people's profile rows, so likes sent at the same moment can't get
 *   past the limit or miss a match.
 * - A like back creates a match, stored once per pair, in the same transaction.
 */

export class NotAvailableError extends Error {
  constructor() {
    super("This person isn't available any more.");
  }
}

export class PassedError extends Error {
  constructor() {
    super("You passed on this person. Undoing a pass is a Premium feature.");
  }
}

export class PremiumRequiredError extends Error {
  constructor() {
    super("Undoing a pass comes with Premium.");
  }
}

export class LikeLimitError extends Error {
  constructor() {
    super("You've used your likes for now. Each one comes back 24 hours after you used it.");
  }
}

/** The pair in the order matches are stored in. */
const pair = (x: string, y: string) => (x < y ? { userA: x, userB: y } : { userA: y, userB: x });

const window = sql`now() - make_interval(hours => ${LIKE_WINDOW_HOURS})`;

/** How many likes someone has left right now: null means unlimited (Premium). */
export async function likeAllowance(
  userId: string,
  limit = DAILY_LIKES,
): Promise<{ limit: number; used: number; remaining: number | null }> {
  const [[row], premium] = await Promise.all([
    getDb()
      .select({ used: sql<number>`count(*)::int` })
      .from(likes)
      .where(and(eq(likes.likerId, userId), sql`${likes.createdAt} > ${window}`)),
    hasPremium(userId),
  ]);
  return { limit, used: row.used, remaining: premium ? null : Math.max(0, limit - row.used) };
}

export async function likePerson(
  viewer: Viewer,
  targetId: string,
  limit = DAILY_LIKES,
): Promise<{ matched: boolean }> {
  if (!(await isVisibleTo(viewer, targetId))) throw new NotAvailableError();
  const result = await getDb().transaction(async (tx) => {
    // Lock both people, always in the same order (so two likes can't deadlock). This
    // serialises the liker's likes, so the count below can't be raced, and makes two
    // people liking each other at the same instant see each other's like, so the match
    // is never missed.
    await tx
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(or(eq(profiles.userId, viewer.id), eq(profiles.userId, targetId)))
      .orderBy(asc(profiles.userId))
      .for("update");

    const [existing] = await tx
      .select({ likerId: likes.likerId })
      .from(likes)
      .where(and(eq(likes.likerId, viewer.id), eq(likes.likedId, targetId)));
    if (!existing) {
      const [passed] = await tx
        .select({ passerId: passes.passerId })
        .from(passes)
        .where(and(eq(passes.passerId, viewer.id), eq(passes.passedId, targetId)));
      // Undoing a pass is a Premium feature (ADR 0013), so a pass can't be liked away.
      if (passed) throw new PassedError();
      // Premium has no daily limit (ADR 0013). The per-minute limit still applies.
      if (!(await hasPremium(viewer.id, tx))) {
        const [{ used }] = await tx
          .select({ used: sql<number>`count(*)::int` })
          .from(likes)
          .where(and(eq(likes.likerId, viewer.id), sql`${likes.createdAt} > ${window}`));
        if (used >= limit) throw new LikeLimitError();
      }
      await tx.insert(likes).values({ likerId: viewer.id, likedId: targetId });
    }

    const [likedBack] = await tx
      .select({ likerId: likes.likerId })
      .from(likes)
      .where(and(eq(likes.likerId, targetId), eq(likes.likedId, viewer.id)));
    if (!likedBack) return { matched: false };
    const created = await tx
      .insert(matches)
      .values(pair(viewer.id, targetId))
      .onConflictDoNothing()
      .returning({ a: matches.userA });
    return { matched: true, isNew: created.length > 0 };
  });
  // Only a new match is announced; liking someone you already matched with isn't.
  if (result.matched && "isNew" in result && result.isNew) {
    await notifyMatch(viewer.id, targetId);
  }
  return { matched: result.matched };
}

/**
 * Passes on someone: they leave your Discover list (unless you choose to show passed
 * people), and they aren't told. Someone you've liked can't be passed.
 */
export async function passPerson(viewer: Viewer, targetId: string): Promise<void> {
  if (!(await isVisibleTo(viewer, targetId))) throw new NotAvailableError();
  const [liked] = await getDb()
    .select({ likerId: likes.likerId })
    .from(likes)
    .where(and(eq(likes.likerId, viewer.id), eq(likes.likedId, targetId)));
  if (liked) return;
  await getDb()
    .insert(passes)
    .values({ passerId: viewer.id, passedId: targetId })
    .onConflictDoNothing();
}

/**
 * Undoes a pass (Premium, ADR 0013, ADR 0029): the person is back in Discover, undecided,
 * so you can like them. Only for someone you can still see, so it can't reach anyone a
 * block, suspension or filter change has since hidden. They're never told either way.
 */
export async function undoPass(viewer: Viewer, targetId: string): Promise<void> {
  if (!(await hasPremium(viewer.id))) throw new PremiumRequiredError();
  if (!(await isVisibleTo(viewer, targetId))) throw new NotAvailableError();
  await getDb()
    .delete(passes)
    .where(and(eq(passes.passerId, viewer.id), eq(passes.passedId, targetId)));
}

/** The person you passed on most recently who's still in your Discover, if any. */
export async function lastPassed(viewer: Viewer): Promise<string | null> {
  const recent = await getDb()
    .select({ id: passes.passedId })
    .from(passes)
    .where(eq(passes.passerId, viewer.id))
    .orderBy(desc(passes.createdAt))
    .limit(20);
  for (const { id } of recent) {
    if (await isVisibleTo(viewer, id)) return id;
  }
  return null;
}

export async function isMatched(a: string, b: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ a: matches.userA })
    .from(matches)
    .where(and(eq(matches.userA, pair(a, b).userA), eq(matches.userB, pair(a, b).userB)));
  return Boolean(row);
}

/** Someone's matches, newest first, with what the Matches tab shows. */
export async function listMatches(userId: string) {
  const other = sql<string>`case when ${matches.userA} = ${userId} then ${matches.userB} else ${matches.userA} end`;
  return getDb()
    .select({
      userId: profiles.userId,
      firstName: profiles.firstName,
      age: sql<number>`extract(year from age(current_date, ${profiles.birthdate}))::int`,
      isDemo: profiles.isDemo,
      matchedAt: matches.createdAt,
      photoId: sql<string | null>`(
        select ${photos.id} from ${photos} where ${photos.userId} = ${profiles.userId}
        order by ${photos.position} limit 1)`,
    })
    .from(matches)
    .innerJoin(profiles, eq(profiles.userId, other))
    .where(or(eq(matches.userA, userId), eq(matches.userB, userId)))
    .orderBy(desc(matches.createdAt), asc(profiles.userId));
}

/**
 * "Likes you" (ADR 0028, ADR 0031). Everyone sees how many people are waiting for an
 * answer; only Premium sees who they are. The list only has people the viewer can see
 * (so they can be liked back); `outside` says how many more are outside the viewer's
 * filters. This is the one place that decides, so no page can show people without Premium.
 */
export async function likesYou(
  viewer: Viewer,
  pages = 1,
): Promise<
  | { premium: false; total: number }
  | { premium: true; total: number; outside: number; people: DiscoverPerson[] }
> {
  const waiting = await countLikesYou(viewer);
  if (!(await hasPremium(viewer.id))) return { premium: false, total: waiting };
  const { total, people } = await listDiscover(viewer, { sort: "newest", pages, likesYou: true });
  return { premium: true, total, outside: Math.max(0, waiting - total), people };
}
