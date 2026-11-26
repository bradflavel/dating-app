/** Like limits (ADR 0013, ADR 0022). Config values, so they can change without new code. */

/** Free likes per rolling 24 hours. Premium removes the cap in Phase 6. */
export const DAILY_LIKES = 250;

/** Each like comes back this long after it was used. */
export const LIKE_WINDOW_HOURS = 24;

/**
 * Anti-abuse limit for everyone, Premium included: likes and passes per minute. High enough
 * for fast swiping (one a second), low enough to stop a script.
 */
export const ACTIONS_PER_MINUTE = 60;
