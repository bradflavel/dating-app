"use server";
import { notFound } from "next/navigation";
import { refresh } from "next/cache";
import { requireUser } from "@/auth/session";
import { isDemoTester } from "@/discovery/testers";
import { alertsOn, checkAlert } from "@/premium/searches";
import { consumeRateLimit } from "@/rate-limit";
import {
  ageDemoChats,
  clearCrowd,
  createDemoProfiles,
  growCrowd,
  DemoSeedError,
  makeDemosLikeTester,
  removeDemoProfiles,
} from "./seed";

/** Demo tools are only for listed testers; to anyone else they don't exist. */
async function requireTester() {
  const user = await requireUser();
  if (!isDemoTester(user.email)) notFound();
  const limit = await consumeRateLimit(`demo:${user.id}`, 10, 3600);
  if (!limit.allowed) throw new DemoSeedError("That's a lot of demo changes. Try again later.");
  return user;
}

export type DemoResult = { message?: string; error?: string };

export async function createDemo(): Promise<DemoResult> {
  try {
    const user = await requireTester();
    const created = await createDemoProfiles(user.id);
    refresh();
    return { message: `Created ${created} demo profiles near you.` };
  } catch (error) {
    if (error instanceof DemoSeedError) return { error: error.message };
    throw error;
  }
}

export async function removeDemo(): Promise<DemoResult> {
  try {
    const user = await requireTester();
    const removed = await removeDemoProfiles(user.id);
    refresh();
    return { message: `Removed ${removed} demo profiles.` };
  } catch (error) {
    if (error instanceof DemoSeedError) return { error: error.message };
    throw error;
  }
}

/** Moves your demo chats 3 days back, to try reminders and closing (ADR 0025). */
export async function ageChats(): Promise<DemoResult> {
  try {
    const user = await requireTester();
    const moved = await ageDemoChats(user.id, 3);
    refresh();
    return {
      message:
        moved === 0
          ? "You have no demo chats with messages yet."
          : `Moved your demo chats 3 days into the past.`,
    };
  } catch (error) {
    if (error instanceof DemoSeedError) return { error: error.message };
    throw error;
  }
}

/** Has more undecided demo profiles like you, so Swipe and List can produce matches. */
export async function moreDemoLikes(): Promise<DemoResult> {
  try {
    const user = await requireTester();
    const added = await makeDemosLikeTester({ id: user.id, email: user.email });
    refresh();
    return {
      message:
        added === 0
          ? "No more demo people to add likes from. Create a new batch first."
          : `${added} more demo ${added === 1 ? "person likes" : "people like"} you now.`,
    };
  } catch (error) {
    if (error instanceof DemoSeedError) return { error: error.message };
    throw error;
  }
}

/**
 * Runs your saved-search alert now instead of waiting for the daily job (ADR 0030). Turn
 * alerts on, create demo profiles, then run this: the new demo people count as new.
 */
export async function runSearchAlert(): Promise<DemoResult> {
  try {
    const user = await requireTester();
    if (!(await alertsOn(user.id))) {
      return { error: "Turn on alerts in Saved searches first (that needs Premium)." };
    }
    const fresh = await checkAlert(user.id, user.email);
    return {
      message:
        fresh === 0
          ? "Nobody new fits your search since the last check."
          : `${fresh} new ${fresh === 1 ? "person fits" : "people fit"} your search. If notifications are on, you've been sent one.`,
    };
  } catch (error) {
    if (error instanceof DemoSeedError) return { error: error.message };
    throw error;
  }
}

/** Adds 5,000 load-test crowd people around you (previews only, Phase 7e). */
export async function addCrowd(): Promise<DemoResult> {
  try {
    const user = await requireTester();
    const size = await growCrowd(user.id);
    refresh();
    return { message: `The crowd now has ${size.toLocaleString("en")} people.` };
  } catch (error) {
    if (error instanceof DemoSeedError) return { error: error.message };
    throw error;
  }
}

export async function removeCrowdAction(): Promise<DemoResult> {
  try {
    await requireTester();
    const removed = await clearCrowd();
    refresh();
    return { message: `Removed ${removed.toLocaleString("en")} crowd people.` };
  } catch (error) {
    if (error instanceof DemoSeedError) return { error: error.message };
    throw error;
  }
}
