import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { jobRuns } from "@/db/schema";

/** How long job run records are kept. */
export const JOB_RUNS_KEPT_DAYS = 90;

/**
 * Runs a scheduled job and records the run (ADR 0032): when it started and finished,
 * whether it worked, and its counts. A failure is recorded by the error's name only, so
 * nothing personal ends up in the record, then re-thrown so the run still fails.
 */
export async function recordRun(
  job: string,
  run: () => Promise<Record<string, number>>,
): Promise<Record<string, number>> {
  const [row] = await getDb().insert(jobRuns).values({ job }).returning({ id: jobRuns.id });
  try {
    const summary = await run();
    await getDb()
      .update(jobRuns)
      .set({ finishedAt: sql`now()`, ok: true, summary })
      .where(eq(jobRuns.id, row.id));
    return summary;
  } catch (error) {
    await getDb()
      .update(jobRuns)
      .set({
        finishedAt: sql`now()`,
        ok: false,
        error: error instanceof Error ? error.name : "unknown",
      })
      .where(eq(jobRuns.id, row.id));
    throw error;
  }
}

/** The most recent runs, newest first, for the moderation page. */
export async function recentRuns(limit = 14) {
  return getDb()
    .select()
    .from(jobRuns)
    .orderBy(sql`${jobRuns.startedAt} desc`)
    .limit(limit);
}

export async function forgetOldRuns(): Promise<number> {
  const deleted = await getDb()
    .delete(jobRuns)
    .where(sql`${jobRuns.startedAt} < now() - make_interval(days => ${JOB_RUNS_KEPT_DAYS})`)
    .returning({ id: jobRuns.id });
  return deleted.length;
}
