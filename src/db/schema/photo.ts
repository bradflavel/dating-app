/**
 * Profile photos (ADR 0019).
 *
 * Image files live in private Vercel Blob storage, never in the database. A row records
 * where a photo's files are and its place in the profile's order (0 is the main photo).
 * Rows are deleted with the profile; deleting the stored files is the app's job
 * (src/photos/data.ts), because the database can't reach blob storage.
 */
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { profiles } from "./profile";

export const photos = pgTable(
  "photos",
  {
    /** Random, so photo URLs reveal nothing about the owner or upload order. */
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => profiles.userId, { onDelete: "cascade" }),
    /** 0-based order on the profile. 0 is the main photo. */
    position: smallint().notNull(),
    width: integer().notNull(),
    height: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("photos_user_position_idx").on(t.userId, t.position),
    check("photos_position_range", sql`${t.position} between 0 and 5`),
  ],
);
