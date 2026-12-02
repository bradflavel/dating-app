import "server-only";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  profiles,
  pushSubscriptions,
  reportMessages,
  reports,
  sessions,
  suspensions,
  users,
} from "@/db/schema";

/**
 * The moderation queue (ADR 0024). Callers must check `requireModerator` first; this
 * module trusts that it's been called.
 */

export type QueueItem = Awaited<ReturnType<typeof listOpenReports>>[number];

/** Open reports, oldest first, each with its copy of the conversation. */
export async function listOpenReports() {
  const db = getDb();
  const open = await db
    .select({
      id: reports.id,
      reporterId: reports.reporterId,
      reportedId: reports.reportedId,
      reason: reports.reason,
      details: reports.details,
      profile: reports.profile,
      messageId: reports.messageId,
      createdAt: reports.createdAt,
      reporterName: profiles.firstName,
      openAboutThem: sql<number>`(select count(*)::int from ${reports} r2
        where r2.reported_id = ${reports.reportedId} and r2.status = 'open')`,
      totalAboutThem: sql<number>`(select count(*)::int from ${reports} r2
        where r2.reported_id = ${reports.reportedId})`,
      stillHere: sql<boolean>`exists (select 1 from ${profiles} p2 where p2.user_id = ${reports.reportedId})`,
      suspended: sql<boolean>`exists (select 1 from ${suspensions} s where s.user_id = ${reports.reportedId})`,
    })
    .from(reports)
    .leftJoin(profiles, eq(profiles.userId, reports.reporterId))
    .where(eq(reports.status, "open"))
    .orderBy(asc(reports.createdAt))
    .limit(50);
  if (open.length === 0) return [];
  const copies = await db
    .select()
    .from(reportMessages)
    .where(
      inArray(
        reportMessages.reportId,
        open.map((r) => r.id),
      ),
    )
    .orderBy(asc(reportMessages.sentAt), asc(reportMessages.messageId));
  return open.map((r) => ({
    ...r,
    messages: copies.filter((m) => m.reportId === r.id),
  }));
}

export async function dismissReport(reportId: string, moderatorEmail: string, note: string) {
  await getDb()
    .update(reports)
    .set({
      status: "dismissed",
      resolvedAt: sql`now()`,
      resolvedBy: moderatorEmail,
      resolutionNote: note,
    })
    .where(and(eq(reports.id, reportId), eq(reports.status, "open")));
}

/**
 * Suspends an account: it's signed out everywhere, can't sign in again, and disappears
 * for everyone (the visibility rule hides suspended people). Its data is kept, so a
 * mistake can be undone. Every open report about it is marked as actioned.
 */
/** Suspends the person a report is about. Who that is comes from the report, never the form. */
export async function suspendReported(reportId: string, moderatorEmail: string, reason: string) {
  const [report] = await getDb()
    .select({ reportedId: reports.reportedId })
    .from(reports)
    .where(eq(reports.id, reportId));
  if (report) await suspendAccount(report.reportedId, moderatorEmail, reason);
}

export async function suspendAccount(userId: string, moderatorEmail: string, reason: string) {
  await getDb().transaction(async (tx) => {
    const [user] = await tx.select({ email: users.email }).from(users).where(eq(users.id, userId));
    if (user) {
      await tx
        .insert(suspensions)
        .values({ userId, email: user.email.toLowerCase(), reason, createdBy: moderatorEmail })
        .onConflictDoNothing();
      await tx.delete(sessions).where(eq(sessions.userId, userId));
      // No more notifications either: they'd name the people they were talking to.
      await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
    }
    await tx
      .update(reports)
      .set({
        status: "actioned",
        resolvedAt: sql`now()`,
        resolvedBy: moderatorEmail,
        resolutionNote: reason,
      })
      .where(and(eq(reports.reportedId, userId), eq(reports.status, "open")));
  });
}

export async function liftSuspension(userId: string) {
  await getDb().delete(suspensions).where(eq(suspensions.userId, userId));
}

export async function listSuspended() {
  return getDb()
    .select({
      userId: suspensions.userId,
      email: suspensions.email,
      reason: suspensions.reason,
      createdAt: suspensions.createdAt,
      createdBy: suspensions.createdBy,
      firstName: profiles.firstName,
    })
    .from(suspensions)
    .leftJoin(profiles, eq(profiles.userId, suspensions.userId))
    .orderBy(desc(suspensions.createdAt));
}

/**
 * Whether this user may not sign in: suspended by id, or by email (so the same Google
 * account can't return as a new user). Called by the auth hook on every new session.
 */
export async function isSuspended(userId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: suspensions.userId })
    .from(suspensions)
    .where(
      or(
        eq(suspensions.userId, userId),
        sql`${suspensions.email} = (select lower(${users.email}) from ${users} where ${users.id} = ${userId})`,
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** Whether anyone has ever reported this person (moderators may then see their photos). */
/** How long after a report is resolved moderators can still see the person's photos. */
export const REPORT_PHOTO_ACCESS_DAYS = 30;

/**
 * Whether this person has an open report, or one resolved recently, so a moderator may
 * look at their photos. Not for ever: a dismissed report from years ago is no reason to.
 */
export async function hasBeenReported(userId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: reports.id })
    .from(reports)
    .where(
      and(
        eq(reports.reportedId, userId),
        sql`(${reports.status} = 'open' or ${reports.resolvedAt} > now() - make_interval(days => ${REPORT_PHOTO_ACCESS_DAYS}))`,
      ),
    )
    .limit(1);
  return Boolean(row);
}
