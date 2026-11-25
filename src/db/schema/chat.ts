/**
 * Messages (ADR 0014, ADR 0023). Stored per pair of people (user_a < user_b) rather than
 * hanging off the match, because messages are kept even if the match ends: a report must
 * still be able to see what was said. Deleted with either person's account.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { profiles } from "./profile";

const person = () =>
  text()
    .notNull()
    .references(() => profiles.userId, { onDelete: "cascade" });

export const messages = pgTable(
  "messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    userA: person(),
    userB: person(),
    senderId: person(),
    body: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** When the recipient first saw it. */
    readAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index("messages_pair_time_idx").on(t.userA, t.userB, t.createdAt),
    index("messages_sender_time_idx").on(t.senderId, t.createdAt),
    check("messages_ordered_pair", sql`${t.userA} < ${t.userB}`),
    check("messages_sender_in_pair", sql`${t.senderId} in (${t.userA}, ${t.userB})`),
    check("messages_body_length", sql`char_length(${t.body}) between 1 and 2000`),
  ],
);

/**
 * "I'm busy this week" (ADR 0025): once per person per chat, it adds a week to that
 * person's current turn. Removed when the chat ends, so a later match starts fresh.
 */
export const busyExtensions = pgTable(
  "busy_extensions",
  {
    userA: person(),
    userB: person(),
    userId: person(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userA, t.userB, t.userId] }),
    check("busy_extensions_ordered_pair", sql`${t.userA} < ${t.userB}`),
    check("busy_extensions_user_in_pair", sql`${t.userId} in (${t.userA}, ${t.userB})`),
  ],
);

export const closeReasonEnum = pgEnum("close_reason", ["polite", "timeout"]);

/**
 * A chat that closed instead of going silent (ADR 0014, ADR 0025): closed politely by one
 * person, or after a week without a reply. The match ends; this row tells the other
 * person (both, after a timeout) what happened, until they dismiss it.
 */
export const closures = pgTable(
  "closures",
  {
    id: uuid().primaryKey().defaultRandom(),
    userA: person(),
    userB: person(),
    /** Who closed it politely, or for a timeout, who didn't reply. */
    closedBy: person(),
    reason: closeReasonEnum().notNull(),
    /** The closing message chosen, for a polite close. */
    message: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    seenByA: boolean().notNull().default(false),
    seenByB: boolean().notNull().default(false),
  },
  (t) => [
    index("closures_user_a_idx").on(t.userA, t.createdAt),
    index("closures_user_b_idx").on(t.userB, t.createdAt),
    check("closures_ordered_pair", sql`${t.userA} < ${t.userB}`),
    check("closures_closer_in_pair", sql`${t.closedBy} in (${t.userA}, ${t.userB})`),
  ],
);
