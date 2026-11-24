/**
 * Fixed-window rate limit counters for app features (ADR 0020), separate from Better
 * Auth's own sign-in limits. One row per key, e.g. "discover:<userId>".
 */
import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const appRateLimits = pgTable("app_rate_limits", {
  key: text().primaryKey(),
  windowStart: timestamp({ withTimezone: true }).notNull(),
  count: integer().notNull(),
});
