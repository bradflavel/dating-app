/**
 * Running the app: a record of each daily job run (ADR 0032), so what it did can be
 * checked later, since Vercel's Hobby plan only keeps logs for an hour; and counts of
 * Content Security Policy violations browsers report (ADR 0034).
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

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

/**
 * Content Security Policy violations browsers have reported (ADR 0034), as counts. Only
 * the directive, the blocked origin (or a keyword such as "inline") and the page's path
 * with ids replaced are kept: never full URLs, which can carry tokens or personal data.
 */
export const cspReports = pgTable(
  "csp_reports",
  {
    id: uuid().primaryKey().defaultRandom(),
    directive: text().notNull(),
    blocked: text().notNull(),
    page: text().notNull(),
    count: integer().notNull().default(1),
    firstSeen: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastSeen: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("csp_reports_kind").on(t.directive, t.blocked, t.page)],
);
