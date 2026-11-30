/**
 * Premium (ADR 0028): each person's Stripe subscription as Stripe last reported it, and
 * the webhook events already handled, so a redelivered event is never applied twice.
 * Nothing here is ever set from what a browser says; only from Stripe's own records.
 */
import { boolean, index, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { profiles } from "./profile";

export const premiumSubscriptions = pgTable(
  "premium_subscriptions",
  {
    userId: text()
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    stripeCustomerId: text().notNull(),
    stripeSubscriptionId: text().notNull().unique(),
    /** Stripe's status (active, past_due, canceled...). Which ones grant Premium is in code. */
    status: text().notNull(),
    /** When it renews, or when it ends if it's been cancelled. */
    currentPeriodEnd: timestamp({ withTimezone: true }).notNull(),
    /** Cancelled: it ends at currentPeriodEnd and won't renew. */
    cancelAtPeriodEnd: boolean().notNull(),
    /** When Stripe created the subscription, to tell an older one from a newer one. */
    stripeCreatedAt: timestamp({ withTimezone: true }).notNull(),
    syncedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("premium_subscriptions_customer_idx").on(t.stripeCustomerId)],
);

export const stripeEvents = pgTable("stripe_events", {
  /** Stripe's event id (evt_...). */
  id: text().primaryKey(),
  type: text().notNull(),
  receivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** What a saved search holds: every Discover filter, as the filters page saves them. */
export type SavedSearchFilters = {
  /** Searches saved before ADR 0038 have `showMe` ("women", "men" or "everyone") instead. */
  genders: string[];
  ageMin: number;
  ageMax: number;
  maxDistanceKm: number;
  hideLiked: boolean;
  showPassed: boolean;
  settings: { field: string; values: string[]; dealbreaker: boolean }[];
};

/**
 * Saved searches (Premium, ADR 0030): named sets of Discover filters to switch between.
 * The filters are checked again whenever one is used, so a saved search can never get
 * round the rules for filtering (ADR 0021).
 */
export const savedSearches = pgTable(
  "saved_searches",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => profiles.userId, { onDelete: "cascade" }),
    name: text().notNull(),
    filters: jsonb().$type<SavedSearchFilters>().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("saved_searches_name").on(t.userId, t.name)],
);

/**
 * "Tell me when new people fit my search" (Premium, ADR 0030), and when it last looked,
 * so each person is only counted as new once.
 */
export const searchAlerts = pgTable("search_alerts", {
  userId: text()
    .primaryKey()
    .references(() => profiles.userId, { onDelete: "cascade" }),
  lastCheckedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
