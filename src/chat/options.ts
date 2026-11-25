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

/** Closure instead of ghosting (ADR 0014, ADR 0025). */
/** Days into your turn before you're nudged to reply, say you're busy or close politely. */
export const REMIND_AFTER_DAYS = 3;
/** Days into your turn before the chat closes, and both people are told. */
export const CLOSE_AFTER_DAYS = 7;
/** Extra days "I'm busy this week" adds. Once per person per chat. */
export const BUSY_EXTENSION_DAYS = 7;
/** Chats with messages someone can have going before they must close one to start another. */
export const MAX_ACTIVE_CHATS = 20;

/** The kind closing messages people choose from. No free text, so a goodbye stays kind. */
export const CLOSING_MESSAGES = [
  "Thanks for chatting! I don't think we're the right match, but I wish you all the best.",
  "I've enjoyed talking, but I'm not feeling a connection. Good luck out there!",
  "I've met someone and want to see where it goes. Thanks for the chat, and all the best.",
] as const;
