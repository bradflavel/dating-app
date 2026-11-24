/**
 * Deeper Discover filters (ADR 0021): one row per person per field they filter on, with
 * the accepted answers and whether it's a dealbreaker. Deleted with the profile.
 */
import { sql } from "drizzle-orm";
import { boolean, check, pgEnum, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { FILTER_FIELDS } from "@/discovery/filter-fields";
import { profiles } from "./profile";

export const filterFieldEnum = pgEnum("filter_field", FILTER_FIELDS);

export const discoveryFilters = pgTable(
  "discovery_filters",
  {
    userId: text()
      .notNull()
      .references(() => profiles.userId, { onDelete: "cascade" }),
    field: filterFieldEnum().notNull(),
    /** Accepted answers: option values, or interest ids for the interests filter. */
    values: text().array().notNull(),
    dealbreaker: boolean().notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.field] }),
    check("discovery_filters_not_empty", sql`cardinality(${t.values}) > 0`),
  ],
);
