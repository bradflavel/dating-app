import "server-only";
import { withoutInvisible } from "@/text/clean";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { getDb, type Tx } from "@/db/client";
import {
  blocks,
  busyExtensions,
  interests,
  likes,
  matches,
  messages,
  passes,
  photos,
  profileInterests,
  profiles,
  reportMessages,
  reports,
  type ReportedProfile,
} from "@/db/schema";
import { canSeeProfile, type Viewer } from "@/discovery/data";
import { notifyQuietly } from "@/notify/events";
import { genderDetailLabels } from "@/profile/options";
import {
  MAX_REPORT_DETAILS,
  MIN_OTHER_DETAILS,
  REPORT_MESSAGES_KEPT,
  type ReportReason,
} from "./options";

/**
 * Blocking, unmatching and reporting (ADR 0024). Every rule is enforced here:
 *
 * - You can block or report anyone you can see, anyone you've exchanged messages with
 *   (even after they unmatched or blocked you, so a harasser can't escape a report by
 *   leaving), and anyone you've blocked.
 * - A block hides both people from each other everywhere (src/discovery/data.ts), ends
 *   any match and removes both likes. Messages are kept for reports.
 * - Unmatching ends the match and removes both likes. It counts as a pass, so they leave
 *   your Discover list. Messages are kept.
 * - A report copies the profile and the conversation as they were, then blocks.
 */

export class SafetyError extends Error {}

const unavailable = () => new SafetyError("This person isn't available any more.");

const pair = (x: string, y: string) => (x < y ? { userA: x, userB: y } : { userA: y, userB: x });

const samePair = (x: string, y: string) => {
  const p = pair(x, y);
  return and(eq(messages.userA, p.userA), eq(messages.userB, p.userB))!;
};

/** Locks both people's profile rows in a fixed order, like likes and messages do. */
async function lockPair(tx: Tx, a: string, b: string) {
  return tx
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(or(eq(profiles.userId, a), eq(profiles.userId, b)))
    .orderBy(asc(profiles.userId))
    .for("update");
}

async function talkedTo(a: string, b: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: messages.id })
    .from(messages)
    .where(samePair(a, b))
    .limit(1);
  return Boolean(row);
}

async function hasBlocked(blockerId: string, blockedId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: blocks.blockerId })
    .from(blocks)
    .where(and(eq(blocks.blockerId, blockerId), eq(blocks.blockedId, blockedId)));
  return Boolean(row);
}

/**
 * Whether the viewer may block or report this person: someone they can see, have talked
 * to, or have already blocked. Anyone else is indistinguishable from someone who doesn't
 * exist.
 */
export async function canActOn(viewer: Viewer, otherId: string): Promise<boolean> {
  if (viewer.id === otherId) return false;
  const [visible, talked, blocked] = await Promise.all([
    canSeeProfile(viewer, otherId),
    talkedTo(viewer.id, otherId),
    hasBlocked(viewer.id, otherId),
  ]);
  return visible || talked || blocked;
}

/** Ends everything between two people except their messages: match, likes, busy marks. */
async function endConnection(tx: Tx, a: string, b: string) {
  const p = pair(a, b);
  await tx
    .delete(busyExtensions)
    .where(and(eq(busyExtensions.userA, p.userA), eq(busyExtensions.userB, p.userB)));
  await tx.delete(matches).where(and(eq(matches.userA, p.userA), eq(matches.userB, p.userB)));
  await tx
    .delete(likes)
    .where(
      or(
        and(eq(likes.likerId, a), eq(likes.likedId, b)),
        and(eq(likes.likerId, b), eq(likes.likedId, a)),
      ),
    );
}

async function blockIn(tx: Tx, blockerId: string, blockedId: string) {
  await tx.insert(blocks).values({ blockerId, blockedId }).onConflictDoNothing();
  await endConnection(tx, blockerId, blockedId);
}

export async function blockPerson(viewer: Viewer, otherId: string): Promise<void> {
  if (!(await canActOn(viewer, otherId))) throw unavailable();
  await getDb().transaction(async (tx) => {
    const people = await lockPair(tx, viewer.id, otherId);
    if (people.length !== 2) throw unavailable();
    await blockIn(tx, viewer.id, otherId);
  });
  // Their open chat or profile refreshes to "ended". Blocks are never announced.
  await notifyQuietly([viewer.id, otherId]);
}

/** Unblocking makes someone visible again if they fit your filters. A match doesn't return. */
export async function unblockPerson(viewerId: string, otherId: string): Promise<void> {
  await getDb()
    .delete(blocks)
    .where(and(eq(blocks.blockerId, viewerId), eq(blocks.blockedId, otherId)));
}

export async function unmatchPerson(viewer: Viewer, otherId: string): Promise<void> {
  const p = pair(viewer.id, otherId);
  await getDb().transaction(async (tx) => {
    await lockPair(tx, viewer.id, otherId);
    const [match] = await tx
      .select({ a: matches.userA })
      .from(matches)
      .where(and(eq(matches.userA, p.userA), eq(matches.userB, p.userB)));
    if (!match) throw new SafetyError("You're not matched with this person any more.");
    await endConnection(tx, viewer.id, otherId);
    // Unmatching says "not for me", so they leave your Discover list like a pass.
    await tx
      .insert(passes)
      .values({ passerId: viewer.id, passedId: otherId })
      .onConflictDoNothing();
  });
  await notifyQuietly([viewer.id, otherId]);
}

export type ReportInput = {
  reason: ReportReason;
  details: string;
  /** A message from the reported person, picked from the chat. */
  messageId?: string;
};

/** Checks a report's details. Returns an error message, or null if it's fine. */
export function reportProblem(input: ReportInput): string | null {
  const details = withoutInvisible(input.details).trim();
  if (details.length > MAX_REPORT_DETAILS) {
    return `Keep the details under ${MAX_REPORT_DETAILS} characters.`;
  }
  if (input.reason === "other" && details.length < MIN_OTHER_DETAILS) {
    return "Tell us a little about what happened.";
  }
  return null;
}

async function snapshotProfile(tx: Tx, userId: string): Promise<ReportedProfile | null> {
  const [p] = await tx
    .select({
      firstName: profiles.firstName,
      age: sql<number>`extract(year from age(current_date, ${profiles.birthdate}))::int`,
      gender: profiles.gender,
      isDemo: profiles.isDemo,
      bio: profiles.bio,
      genderDetails: profiles.genderDetails,
    })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  if (!p) return null;
  const [labels, photoRows] = await Promise.all([
    tx
      .select({ label: interests.label })
      .from(profileInterests)
      .innerJoin(interests, eq(interests.id, profileInterests.interestId))
      .where(eq(profileInterests.userId, userId))
      .orderBy(asc(interests.label)),
    tx
      .select({ id: photos.id })
      .from(photos)
      .where(eq(photos.userId, userId))
      .orderBy(asc(photos.position)),
  ]);
  return {
    ...p,
    genderDetails: genderDetailLabels(p.genderDetails),
    interests: labels.map((l) => l.label),
    photoIds: photoRows.map((r) => r.id),
  };
}

/**
 * Reports someone and blocks them. The report keeps its own copy of their profile and of
 * the conversation, so it still holds the evidence if either of them deletes anything.
 * Reporting the same person again while a report is open just blocks.
 */
export async function reportPerson(
  viewer: Viewer,
  otherId: string,
  input: ReportInput,
): Promise<void> {
  const problem = reportProblem(input);
  if (problem) throw new SafetyError(problem);
  if (!(await canActOn(viewer, otherId))) throw unavailable();

  await getDb().transaction(async (tx) => {
    const people = await lockPair(tx, viewer.id, otherId);
    if (people.length !== 2) throw unavailable();
    const profile = await snapshotProfile(tx, otherId);
    if (!profile) throw unavailable();
    // A picked message must be one the reported person sent in this chat.
    const flagged = input.messageId
      ? await theirMessage(tx, viewer.id, otherId, input.messageId)
      : null;
    if (input.messageId && !flagged) throw new SafetyError("That message can't be reported.");

    const [report] = await tx
      .insert(reports)
      .values({
        reporterId: viewer.id,
        reportedId: otherId,
        reason: input.reason,
        details: withoutInvisible(input.details).trim(),
        profile,
        messageId: flagged?.id ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: reports.id });

    if (report) {
      const recent = await tx
        .select({
          id: messages.id,
          senderId: messages.senderId,
          body: messages.body,
          createdAt: messages.createdAt,
        })
        .from(messages)
        .where(samePair(viewer.id, otherId))
        .orderBy(desc(messages.createdAt))
        .limit(REPORT_MESSAGES_KEPT);
      // The picked message is always kept, even if it's older than the recent ones.
      if (flagged && !recent.some((m) => m.id === flagged.id)) recent.push(flagged);
      if (recent.length > 0) {
        await tx.insert(reportMessages).values(
          recent.map((m) => ({
            reportId: report.id,
            messageId: m.id,
            fromReported: m.senderId === otherId,
            body: m.body,
            sentAt: m.createdAt,
          })),
        );
      }
    }
    await blockIn(tx, viewer.id, otherId);
  });
  await notifyQuietly([viewer.id, otherId]);
}

/** A message `otherId` sent in their chat with `viewerId`, or null. */
async function theirMessage(
  db: Tx | ReturnType<typeof getDb>,
  viewerId: string,
  otherId: string,
  id: string,
) {
  const [row] = await db
    .select({
      id: messages.id,
      senderId: messages.senderId,
      body: messages.body,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .where(and(eq(messages.id, id), samePair(viewerId, otherId), eq(messages.senderId, otherId)));
  return row ?? null;
}

/**
 * A message to show on the report form: one the other person sent the viewer, if the
 * viewer may report them.
 */
export async function reportableMessage(viewer: Viewer, otherId: string, messageId: string) {
  if (!(await canActOn(viewer, otherId))) return null;
  const row = await theirMessage(getDb(), viewer.id, otherId, messageId);
  return row ? { id: row.id, body: row.body, sentAt: row.createdAt } : null;
}

/** The first name of someone the viewer may act on, for the report form. */
export async function reportTarget(viewer: Viewer, otherId: string) {
  if (!(await canActOn(viewer, otherId))) return null;
  const [row] = await getDb()
    .select({ userId: profiles.userId, firstName: profiles.firstName })
    .from(profiles)
    .where(eq(profiles.userId, otherId));
  return row ?? null;
}

/** People the viewer has blocked, most recent first. */
export async function listBlocked(viewerId: string) {
  return getDb()
    .select({ userId: profiles.userId, firstName: profiles.firstName, blockedAt: blocks.createdAt })
    .from(blocks)
    .innerJoin(profiles, eq(profiles.userId, blocks.blockedId))
    .where(eq(blocks.blockerId, viewerId))
    .orderBy(desc(blocks.createdAt));
}

/**
 * Conversations that have ended (unmatched by either person, or a block either way),
 * so someone can still be reported after they've gone. People the viewer blocked are
 * listed under blocked instead.
 */
export async function listEndedConversations(viewerId: string) {
  const other = sql<string>`case when ${messages.userA} = ${viewerId} then ${messages.userB} else ${messages.userA} end`;
  const rows = await getDb()
    .select({ userId: other, lastAt: sql<string>`max(${messages.createdAt})` })
    .from(messages)
    .where(
      and(
        or(eq(messages.userA, viewerId), eq(messages.userB, viewerId)),
        sql`not exists (select 1 from ${matches} m where m.user_a = ${messages.userA} and m.user_b = ${messages.userB})`,
        sql`not exists (select 1 from ${blocks} b where b.blocker_id = ${viewerId} and b.blocked_id = ${other})`,
      ),
    )
    // One row per pair; the viewer is in every pair, so the pair decides who the other is.
    .groupBy(messages.userA, messages.userB)
    .orderBy(desc(sql`max(${messages.createdAt})`));
  if (rows.length === 0) return [];
  const names = await getDb()
    .select({ userId: profiles.userId, firstName: profiles.firstName })
    .from(profiles)
    .where(
      inArray(
        profiles.userId,
        rows.map((r) => r.userId),
      ),
    );
  const byId = new Map(names.map((n) => [n.userId, n.firstName]));
  return rows
    .filter((r) => byId.has(r.userId))
    .map((r) => ({ userId: r.userId, firstName: byId.get(r.userId)!, lastAt: new Date(r.lastAt) }));
}
