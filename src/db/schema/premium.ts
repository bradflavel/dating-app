/**
 * Premium (ADR 0028): each person's Stripe subscription as Stripe last reported it, and
 * the webhook events already handled, so a redelivered event is never applied twice.
 * Nothing here is ever set from what a browser says; only from Stripe's own records.
 */
import { boolean, index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { users } from "./auth";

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
