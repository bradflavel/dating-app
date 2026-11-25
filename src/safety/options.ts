/** Safety tools (ADR 0024). Shared by the server rules, the forms and the schema. */

export const REPORT_REASONS = [
  { value: "fake", label: "Fake profile or scam" },
  { value: "inappropriate", label: "Inappropriate photos or messages" },
  { value: "harassment", label: "Harassment or threats" },
  { value: "underage", label: "Might be under 18" },
  { value: "offline", label: "Something happened when we met" },
  { value: "other", label: "Something else" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["value"];
export const REPORT_REASON_VALUES = REPORT_REASONS.map((r) => r.value) as [
  ReportReason,
  ...ReportReason[],
];

export const REPORT_STATUS_VALUES = ["open", "actioned", "dismissed"] as const;
export type ReportStatus = (typeof REPORT_STATUS_VALUES)[number];

export const MAX_REPORT_DETAILS = 1000;
/** "Something else" needs a few words, so a moderator knows what to look for. */
export const MIN_OTHER_DETAILS = 10;
/** The most recent messages copied into a report as evidence. */
export const REPORT_MESSAGES_KEPT = 200;

/** Reports per person per day, so the queue can't be flooded. */
export const REPORTS_PER_DAY = 10;
/** Blocks, unblocks and unmatches per person per minute. */
export const SAFETY_ACTIONS_PER_MINUTE = 30;
