/**
 * Safety (ADR 0024): blocks, reports with copies of the evidence, and suspended accounts.
 *
 * Blocks belong to both people's profiles and go when either account does. Reports and
 * suspensions deliberately don't reference accounts: a report must survive the reported
 * person deleting their account, and a suspension must still apply if they sign up again.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { REPORT_REASON_VALUES, REPORT_STATUS_VALUES } from "@/safety/options";
import { profiles } from "./profile";

const person = () =>
  text()
    .notNull()
    .references(() => profiles.userId, { onDelete: "cascade" });

export const blocks = pgTable(
  "blocks",
  {
    blockerId: person(),
    blockedId: person(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    index("blocks_blocked_idx").on(t.blockedId),
    check("blocks_not_self", sql`${t.blockerId} <> ${t.blockedId}`),
  ],
);

export const reportReasonEnum = pgEnum("report_reason", REPORT_REASON_VALUES);
export const reportStatusEnum = pgEnum("report_status", REPORT_STATUS_VALUES);

/** What the reported profile looked like when it was reported. */
export type ReportedProfile = {
  firstName: string;
  age: number;
  gender: string;
  isDemo: boolean;
  /** Missing from reports made before bios existed. */
  bio?: string;
  /** Labels, as shown on the profile. Missing from reports made before ADR 0038. */
  genderDetails?: string[];
  interests: string[];
  photoIds: string[];
};

export const reports = pgTable(
  "reports",
  {
    id: uuid().primaryKey().defaultRandom(),
    reporterId: text().notNull(),
    reportedId: text().notNull(),
    reason: reportReasonEnum().notNull(),
    details: text().notNull().default(""),
    profile: jsonb().$type<ReportedProfile>().notNull(),
    /** The message the reporter pointed to, if they reported one from the chat. */
    messageId: uuid(),
    status: reportStatusEnum().notNull().default("open"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp({ withTimezone: true }),
    /** The moderator's email. */
    resolvedBy: text(),
    resolutionNote: text(),
  },
  (t) => [
    index("reports_status_time_idx").on(t.status, t.createdAt),
    index("reports_reported_idx").on(t.reportedId),
    // One open report per person about the same person: repeats add nothing.
    uniqueIndex("reports_one_open_per_pair")
      .on(t.reporterId, t.reportedId)
      .where(sql`${t.status} = 'open'`),
    check("reports_details_length", sql`char_length(${t.details}) <= 1000`),
    check("reports_not_self", sql`${t.reporterId} <> ${t.reportedId}`),
  ],
);

/** Copies of the conversation at the time of the report, kept even if messages go. */
export const reportMessages = pgTable(
  "report_messages",
  {
    reportId: uuid()
      .notNull()
      .references(() => reports.id, { onDelete: "cascade" }),
    messageId: uuid().notNull(),
    /** Sent by the reported person (otherwise by the reporter). */
    fromReported: boolean().notNull(),
    body: text().notNull(),
    sentAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.reportId, t.messageId] })],
);

export const suspensions = pgTable("suspensions", {
  userId: text().primaryKey(),
  /** Lower-cased, so the same Google account can't come back as a new user. */
  email: text().notNull(),
  reason: text().notNull().default(""),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  /** The moderator's email. */
  createdBy: text().notNull(),
});
