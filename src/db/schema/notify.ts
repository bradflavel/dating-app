/**
 * Notifications (ADR 0026): the push subscriptions of each person's devices, and which
 * day-3 reminders have been sent, so the daily job never sends one twice.
 */
import { sql } from "drizzle-orm";
import { check, index, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { profiles } from "./profile";

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Where the browser's push service accepts messages. Checked against known services. */
    endpoint: text().notNull().unique(),
    /** The browser's encryption keys, so only that device can read a notification. */
    p256dh: text().notNull(),
    auth: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("push_subscriptions_user_idx").on(t.userId),
    check("push_subscriptions_https", sql`${t.endpoint} like 'https://%'`),
  ],
);

const person = () =>
  text()
    .notNull()
    .references(() => profiles.userId, { onDelete: "cascade" });

/** The last message each chat's reminder was sent for. A new message means a new turn. */
export const turnReminders = pgTable(
  "turn_reminders",
  {
    userA: person(),
    userB: person(),
    messageId: uuid().notNull(),
    sentAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userA, t.userB] }),
    check("turn_reminders_ordered_pair", sql`${t.userA} < ${t.userB}`),
  ],
);
