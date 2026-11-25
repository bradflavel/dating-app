/** Chat settings (ADR 0014, ADR 0023). Config values, so they can change without new code. */

/** Opening messages must be at least this long. */
export const MIN_OPENER_LENGTH = 20;
/** Longest message allowed. */
export const MAX_MESSAGE_LENGTH = 2000;
/**
 * How similar (pg_trgm similarity, 0 to 1) an opener can be to one of your recent openers
 * before you're asked to personalise it.
 */
export const OPENER_SIMILARITY_LIMIT = 0.6;
/** How many of your most recent openers a new one is compared with. */
export const OPENERS_COMPARED = 50;
/** Messages per person per minute. */
export const MESSAGES_PER_MINUTE = 20;
/** How often an open chat checks for new messages until real-time delivery (Phase 5d). */
export const CHAT_REFRESH_SECONDS = 5;
