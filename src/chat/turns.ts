import { BUSY_EXTENSION_DAYS, CLOSE_AFTER_DAYS, REMIND_AFTER_DAYS } from "./options";

/**
 * Whose turn it is in a chat, and when it closes (ADR 0014, ADR 0025). Pure, so the rules
 * are easy to test; the server feeds it from the database.
 *
 * - Before anyone has written, nobody's turn and no clock.
 * - After that it's the turn of whoever didn't send the last message.
 * - The clock runs from the last message: a nudge after 3 days, closing after 7, or 14 if
 *   the person whose turn it is said they're busy during this turn.
 */
export type Turn =
  | { kind: "none" }
  | {
      kind: "mine" | "theirs";
      since: Date;
      closesAt: Date;
      /** The person whose turn it is said they're busy during this turn. */
      busy: boolean;
      /** Show the "it's been a while" nudge (only ever to the person whose turn it is). */
      nudge: boolean;
      /** Whole days since the turn began. */
      daysWaiting: number;
      /** Whole days left before it closes, rounded up. */
      daysLeft: number;
    };

const DAY = 24 * 60 * 60 * 1000;

export function turnFor(
  viewerId: string,
  last: { senderId: string; at: Date } | null,
  /** When the person whose turn it is used "I'm busy", if ever. */
  busyAt: Date | null,
  now: Date = new Date(),
): Turn {
  if (!last) return { kind: "none" };
  const busy = busyAt !== null && busyAt >= last.at;
  const closesAt = new Date(
    last.at.getTime() + (CLOSE_AFTER_DAYS + (busy ? BUSY_EXTENSION_DAYS : 0)) * DAY,
  );
  const mine = last.senderId !== viewerId;
  const nudge = mine && !busy && now.getTime() - last.at.getTime() >= REMIND_AFTER_DAYS * DAY;
  return {
    kind: mine ? "mine" : "theirs",
    since: last.at,
    closesAt,
    busy,
    nudge,
    daysWaiting: Math.floor((now.getTime() - last.at.getTime()) / DAY),
    daysLeft: daysUntil(closesAt, now),
  };
}

/** Whole days left until a time, rounded up, never below zero. */
export function daysUntil(when: Date, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((when.getTime() - now.getTime()) / DAY));
}
