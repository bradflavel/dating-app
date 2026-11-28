import "server-only";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { getDb, type Tx } from "@/db/client";
import { busyExtensions, closures, likes, matches, messages, passes, profiles } from "@/db/schema";
import { notifyClosure, notifyQuietly } from "@/notify/events";
import { blockedBetween, suspended } from "@/safety/sql";
import {
  BUSY_EXTENSION_DAYS,
  CLOSE_AFTER_DAYS,
  CLOSING_MESSAGES,
  MAX_ACTIVE_CHATS,
} from "./options";

/**
 * Closure instead of ghosting (ADR 0014, ADR 0025). The rules, all enforced here:
 *
 * - On your turn you can say "I'm busy this week" once per chat, which adds a week.
 * - You can close a chat politely at any time with one of the kind closing messages.
 * - A chat closes by itself 7 days into someone's turn (14 if they said they're busy).
 * - Closing ends the match like unmatching, keeps the messages, and tells the other
 *   person (both people, after a timeout) instead of leaving them in silence.
 *
 * Overdue chats are closed whenever either person opens their chats, and once a day by a
 * scheduled job for everyone else, so a closure never depends on the job's timing.
 */

export class ClosureError extends Error {}

const pair = (x: string, y: string) => (x < y ? { userA: x, userB: y } : { userA: y, userB: x });

const inPair = (table: typeof busyExtensions | typeof closures, a: string, b: string) => {
  const p = pair(a, b);
  return and(eq(table.userA, p.userA), eq(table.userB, p.userB))!;
};

async function lockPair(tx: Tx, a: string, b: string) {
  return tx
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(or(eq(profiles.userId, a), eq(profiles.userId, b)))
    .orderBy(asc(profiles.userId))
    .for("update");
}

async function isMatchedIn(tx: Tx, a: string, b: string): Promise<boolean> {
  const p = pair(a, b);
  const [row] = await tx
    .select({ a: matches.userA })
    .from(matches)
    .where(and(eq(matches.userA, p.userA), eq(matches.userB, p.userB)));
  return Boolean(row);
}

/** Whether either person has been suspended (ADR 0024): their chats are frozen. */
async function eitherSuspended(tx: Tx, a: string, b: string): Promise<boolean> {
  const [row] = await tx
    .execute<{ yes: boolean }>(
      sql`select (${suspended(sql`${a}`)} or ${suspended(sql`${b}`)}) as yes`,
    )
    .then((r) => r.rows);
  return Boolean(row?.yes);
}

async function lastMessage(tx: Tx, a: string, b: string) {
  const p = pair(a, b);
  const [row] = await tx
    .select({ senderId: messages.senderId, at: messages.createdAt })
    .from(messages)
    .where(and(eq(messages.userA, p.userA), eq(messages.userB, p.userB)))
    .orderBy(desc(messages.createdAt))
    .limit(1);
  return row ?? null;
}

/**
 * Ends a chat: the match, both likes and any busy extensions go, and a closure records
 * what happened. `closedBy` passes on the other person, so they leave each other's
 * Discover lists the way an unmatch does. Does nothing if the chat already ended.
 */
async function closeIn(
  tx: Tx,
  a: string,
  b: string,
  closure: { closedBy: string; reason: "polite" | "timeout"; message: string | null },
): Promise<boolean> {
  if (!(await isMatchedIn(tx, a, b))) return false;
  const p = pair(a, b);
  const other = closure.closedBy === a ? b : a;
  await tx.delete(matches).where(and(eq(matches.userA, p.userA), eq(matches.userB, p.userB)));
  await tx
    .delete(likes)
    .where(
      or(
        and(eq(likes.likerId, a), eq(likes.likedId, b)),
        and(eq(likes.likerId, b), eq(likes.likedId, a)),
      ),
    );
  await tx.delete(busyExtensions).where(inPair(busyExtensions, a, b));
  await tx
    .insert(passes)
    .values({ passerId: closure.closedBy, passedId: other })
    .onConflictDoNothing();
  await tx.insert(closures).values({
    ...p,
    ...closure,
    // Whoever closed politely already knows; after a timeout both people are told.
    seenByA: closure.reason === "polite" && closure.closedBy === p.userA,
    seenByB: closure.reason === "polite" && closure.closedBy === p.userB,
  });
  return true;
}

export async function closePolitely(
  viewerId: string,
  otherId: string,
  messageIndex: number,
): Promise<void> {
  const message = CLOSING_MESSAGES[messageIndex];
  if (message === undefined) throw new ClosureError("Choose a closing message.");
  await getDb().transaction(async (tx) => {
    await lockPair(tx, viewerId, otherId);
    if (
      !(await isMatchedIn(tx, viewerId, otherId)) ||
      (await eitherSuspended(tx, viewerId, otherId))
    ) {
      throw new ClosureError("This chat has already ended.");
    }
    // The goodbye is also kept as an ordinary message, like the rest of the chat.
    await tx
      .insert(messages)
      .values({ ...pair(viewerId, otherId), senderId: viewerId, body: message });
    await closeIn(tx, viewerId, otherId, { closedBy: viewerId, reason: "polite", message });
  });
  await notifyClosure({
    ...pair(viewerId, otherId),
    closedBy: viewerId,
    reason: "polite",
    message,
  });
}

/** "I'm busy this week": only on your turn, once per chat. */
export async function markBusy(viewerId: string, otherId: string): Promise<void> {
  await getDb().transaction(async (tx) => {
    await lockPair(tx, viewerId, otherId);
    if (
      !(await isMatchedIn(tx, viewerId, otherId)) ||
      (await eitherSuspended(tx, viewerId, otherId))
    ) {
      throw new ClosureError("This chat has already ended.");
    }
    const last = await lastMessage(tx, viewerId, otherId);
    if (!last || last.senderId === viewerId) {
      throw new ClosureError("You can only say you're busy when it's your turn to reply.");
    }
    const [used] = await tx
      .insert(busyExtensions)
      .values({ ...pair(viewerId, otherId), userId: viewerId })
      .onConflictDoNothing()
      .returning({ userId: busyExtensions.userId });
    if (!used) throw new ClosureError("You've already said you're busy in this chat.");
  });
  await notifyQuietly([viewerId, otherId]);
}

/**
 * Closes every overdue chat, or only one person's. Returns how many closed. Safe to run
 * any number of times, from several places at once: each chat is re-checked under a lock.
 */
export async function closeOverdue(userId?: string): Promise<number> {
  const db = getDb();
  const overdue = await db
    .execute<{ user_a: string; user_b: string; sender_id: string }>(
      sql`
      with last as (
        select distinct on (m.user_a, m.user_b) m.user_a, m.user_b, m.sender_id, m.created_at
        from ${messages} m
        join ${matches} x on x.user_a = m.user_a and x.user_b = m.user_b
        -- A suspended person's chats are frozen: nobody is told anything about them.
        where not ${suspended(sql`m.user_a`)} and not ${suspended(sql`m.user_b`)}
        ${userId ? sql`and ${userId} in (m.user_a, m.user_b)` : sql``}
        order by m.user_a, m.user_b, m.created_at desc
      )
      select l.user_a, l.user_b, l.sender_id from last l
      left join ${busyExtensions} b
        on b.user_a = l.user_a and b.user_b = l.user_b and b.user_id <> l.sender_id
        and b.created_at >= l.created_at
      where l.created_at + make_interval(days => ${CLOSE_AFTER_DAYS})
        + case when b.user_id is null then interval '0' else make_interval(days => ${BUSY_EXTENSION_DAYS}) end
        < now()`,
    )
    .then((r) => r.rows);

  let closed = 0;
  for (const chat of overdue) {
    const lapsed = chat.sender_id === chat.user_a ? chat.user_b : chat.user_a;
    const done = await db.transaction(async (tx) => {
      await lockPair(tx, chat.user_a, chat.user_b);
      // Re-check under the lock: a reply may have arrived since the query above.
      const last = await lastMessage(tx, chat.user_a, chat.user_b);
      if (!last || last.senderId !== chat.sender_id) return false;
      return closeIn(tx, chat.user_a, chat.user_b, {
        closedBy: lapsed,
        reason: "timeout",
        message: null,
      });
    });
    if (done) {
      closed += 1;
      await notifyClosure({
        userA: chat.user_a,
        userB: chat.user_b,
        closedBy: lapsed,
        reason: "timeout",
        message: null,
      });
    }
  }
  return closed;
}

/** Chats with at least one message: the ones that count towards the cap. */
export async function countActiveChats(
  tx: Tx | ReturnType<typeof getDb>,
  userId: string,
): Promise<number> {
  const [{ count }] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(matches)
    .where(
      and(
        or(eq(matches.userA, userId), eq(matches.userB, userId)),
        sql`exists (select 1 from ${messages} m where m.user_a = ${matches.userA} and m.user_b = ${matches.userB})`,
      ),
    );
  return count;
}

export async function assertCanStartChat(tx: Tx, userId: string): Promise<void> {
  if ((await countActiveChats(tx, userId)) >= MAX_ACTIVE_CHATS) {
    throw new ClosureError(
      `You have ${MAX_ACTIVE_CHATS} chats going. Close one politely to start a new one.`,
    );
  }
}

export type ClosureNotice = {
  id: string;
  otherId: string;
  firstName: string;
  /** They closed it politely, or it timed out on their turn, or on mine. */
  kind: "they-closed" | "they-timed-out" | "i-timed-out";
  message: string | null;
  at: Date;
};

const other = (userId: string) =>
  sql<string>`case when ${closures.userA} = ${userId} then ${closures.userB} else ${closures.userA} end`;

function noticeKind(
  userId: string,
  c: { reason: string; closedBy: string },
): ClosureNotice["kind"] {
  if (c.reason === "polite") return "they-closed";
  return c.closedBy === userId ? "i-timed-out" : "they-timed-out";
}

/** Closures this person hasn't dismissed yet, newest first. Never across a block. */
export async function listClosureNotices(userId: string): Promise<ClosureNotice[]> {
  const rows = await getDb()
    .select({
      id: closures.id,
      otherId: other(userId),
      firstName: profiles.firstName,
      reason: closures.reason,
      closedBy: closures.closedBy,
      message: closures.message,
      at: closures.createdAt,
    })
    .from(closures)
    .innerJoin(profiles, eq(profiles.userId, other(userId)))
    .where(
      and(
        or(
          and(eq(closures.userA, userId), eq(closures.seenByA, false)),
          and(eq(closures.userB, userId), eq(closures.seenByB, false)),
        ),
        sql`not ${blockedBetween(sql`${userId}`, other(userId))}`,
        sql`not ${suspended(other(userId))}`,
      ),
    )
    .orderBy(desc(closures.createdAt));
  return rows.map((r) => ({
    id: r.id,
    otherId: r.otherId,
    firstName: r.firstName,
    kind: noticeKind(userId, r),
    message: r.message,
    at: r.at,
  }));
}

export async function dismissClosureNotice(userId: string, closureId: string): Promise<void> {
  await getDb()
    .update(closures)
    .set({
      seenByA: sql`case when ${closures.userA} = ${userId} then true else ${closures.seenByA} end`,
      seenByB: sql`case when ${closures.userB} = ${userId} then true else ${closures.seenByB} end`,
    })
    .where(
      and(eq(closures.id, closureId), or(eq(closures.userA, userId), eq(closures.userB, userId))),
    );
}

/** How the most recent chat between two people closed, for the chat page. Never across a block. */
export async function latestClosure(viewerId: string, otherId: string) {
  const [row] = await getDb()
    .select({
      reason: closures.reason,
      closedBy: closures.closedBy,
      message: closures.message,
      at: closures.createdAt,
      firstName: profiles.firstName,
    })
    .from(closures)
    .innerJoin(profiles, eq(profiles.userId, otherId))
    .where(
      and(
        inPair(closures, viewerId, otherId),
        sql`not ${blockedBetween(sql`${viewerId}`, sql`${otherId}`)}`,
        sql`not ${suspended(sql`${otherId}`)}`,
      ),
    )
    .orderBy(desc(closures.createdAt))
    .limit(1);
  if (!row) return null;
  return { ...row, kind: noticeKind(viewerId, row) };
}

/** When each person in a chat used "I'm busy", if they have. */
export async function busyTimes(a: string, b: string) {
  const rows = await getDb()
    .select({ userId: busyExtensions.userId, at: busyExtensions.createdAt })
    .from(busyExtensions)
    .where(inPair(busyExtensions, a, b));
  return new Map(rows.map((r) => [r.userId, r.at]));
}
