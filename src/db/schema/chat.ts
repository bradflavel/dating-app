/**
 * Messages (ADR 0014, ADR 0023). Stored per pair of people (user_a < user_b) rather than
 * hanging off the match, because messages are kept even if the match ends: a report must
 * still be able to see what was said. Deleted with either person's account.
 */
import { sql } from "drizzle-orm";
import { check, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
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
