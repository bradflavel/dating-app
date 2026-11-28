/**
 * Running the app (ADR 0032): a record of each daily job run, so what it did can be
 * checked later. Vercel's Hobby plan only keeps logs for an hour.
 */
import { boolean, index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const jobRuns = pgTable(
  "job_runs",
  {
    id: uuid().primaryKey().defaultRandom(),
    job: text().notNull(),
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp({ withTimezone: true }),
    ok: boolean(),
    /** Counts only (closed, reminded, deleted...), never anything about a person. */
    summary: jsonb().$type<Record<string, number>>(),
    /** The error's name if it failed; never its message, which can contain data. */
    error: text(),
  },
  (t) => [index("job_runs_started_idx").on(t.startedAt)],
);
