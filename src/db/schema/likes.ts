/**
 * Likes, passes and matches (ADR 0022). All reference profiles and are deleted with them.
 * A match is stored once per pair, with the two ids in a fixed order (user_a < user_b),
 * so a pair can never be matched twice.
 */
import { sql } from "drizzle-orm";
import { check, index, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { profiles } from "./profile";

const person = () =>
  text()
    .notNull()
    .references(() => profiles.userId, { onDelete: "cascade" });

export const likes = pgTable(
  "likes",
  {
    likerId: person(),
    likedId: person(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.likerId, t.likedId] }),
    index("likes_liked_idx").on(t.likedId),
    index("likes_liker_recent_idx").on(t.likerId, t.createdAt),
    check("likes_not_self", sql`${t.likerId} <> ${t.likedId}`),
  ],
);

export const passes = pgTable(
  "passes",
  {
    passerId: person(),
    passedId: person(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.passerId, t.passedId] }),
    check("passes_not_self", sql`${t.passerId} <> ${t.passedId}`),
  ],
);

export const matches = pgTable(
  "matches",
  {
    userA: person(),
    userB: person(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userA, t.userB] }),
    index("matches_user_b_idx").on(t.userB),
    check("matches_ordered_pair", sql`${t.userA} < ${t.userB}`),
  ],
);
