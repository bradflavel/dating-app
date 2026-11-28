"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/auth/session";
import { consumeRateLimit } from "@/rate-limit";
import {
  lastPassed,
  LikeLimitError,
  likePerson,
  NotAvailableError,
  PassedError,
  passPerson,
  PremiumRequiredError,
  undoPass,
} from "./data";
import { ACTIONS_PER_MINUTE } from "./options";

/**
 * Like and pass actions. The user comes from the session, the target id is validated,
 * and every rule lives in src/likes/data.ts. Likes and passes share a per-minute limit
 * that applies to everyone, Premium included (ADR 0013).
 */
export type LikeResult = { matched?: boolean; error?: string };

const target = z.string().min(1).max(100);

async function checked(userId: string): Promise<string | null> {
  const limit = await consumeRateLimit(`likes:${userId}`, ACTIONS_PER_MINUTE, 60);
  return limit.allowed ? null : "Slow down a little. Try again in a minute.";
}

export async function like(targetId: string): Promise<LikeResult> {
  const user = await requireUser();
  if (!target.safeParse(targetId).success)
    return { error: "This person isn't available any more." };
  const slow = await checked(user.id);
  if (slow) return { error: slow };
  try {
    const { matched } = await likePerson({ id: user.id, email: user.email }, targetId);
    // On a match the page waits until the "It's a match" pop-up is closed, so the card
    // doesn't vanish from under it. The browser refreshes then.
    if (!matched) refresh();
    return { matched };
  } catch (error) {
    if (
      error instanceof LikeLimitError ||
      error instanceof NotAvailableError ||
      error instanceof PassedError
    ) {
      return { error: error.message };
    }
    throw error;
  }
}

export async function pass(targetId: string): Promise<LikeResult> {
  const user = await requireUser();
  if (!target.safeParse(targetId).success)
    return { error: "This person isn't available any more." };
  const slow = await checked(user.id);
  if (slow) return { error: slow };
  try {
    await passPerson({ id: user.id, email: user.email }, targetId);
    refresh();
    return {};
  } catch (error) {
    if (error instanceof NotAvailableError) return { error: error.message };
    throw error;
  }
}

/** Undoes a pass on this person (Premium). */
export async function undo(targetId: string): Promise<LikeResult> {
  const user = await requireUser();
  if (!target.safeParse(targetId).success)
    return { error: "This person isn't available any more." };
  const slow = await checked(user.id);
  if (slow) return { error: slow };
  try {
    await undoPass({ id: user.id, email: user.email }, targetId);
    refresh();
    return {};
  } catch (error) {
    if (error instanceof PremiumRequiredError || error instanceof NotAvailableError) {
      return { error: error.message };
    }
    throw error;
  }
}

/** Swipe's "Undo": brings back the last person passed on. Returns who, to show them next. */
export async function rewind(): Promise<LikeResult & { userId?: string }> {
  const user = await requireUser();
  const slow = await checked(user.id);
  if (slow) return { error: slow };
  const viewer = { id: user.id, email: user.email };
  const last = await lastPassed(viewer);
  if (!last) return { error: "There's nobody to bring back." };
  try {
    await undoPass(viewer, last);
    return { userId: last };
  } catch (error) {
    if (error instanceof PremiumRequiredError || error instanceof NotAvailableError) {
      return { error: error.message };
    }
    throw error;
  }
}
