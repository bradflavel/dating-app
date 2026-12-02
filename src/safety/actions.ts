"use server";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/auth/session";
import { consumeRateLimit } from "@/rate-limit";
import {
  blockPerson,
  reportPerson,
  reportProblem,
  SafetyError,
  unblockPerson,
  unmatchPerson,
} from "./data";
import { REPORT_REASON_VALUES, REPORTS_PER_DAY, SAFETY_ACTIONS_PER_MINUTE } from "./options";

/**
 * Block, unblock, unmatch and report. The user comes from the session, input is
 * validated here, and every rule lives in src/safety/data.ts.
 */
export type SafetyResult = { error?: string };

const personId = z.string().min(1).max(100);
/** Where to go afterwards: the person is gone from wherever you were. */
const after = z.enum(["chats", "discover", "safety"]);
const destinations = { chats: "/chats", discover: "/discover", safety: "/safety" } as const;

async function slowDown(userId: string): Promise<string | null> {
  const limit = await consumeRateLimit(`safety:${userId}`, SAFETY_ACTIONS_PER_MINUTE, 60);
  return limit.allowed ? null : "Slow down a little. Try again in a minute.";
}

async function run(
  otherId: string,
  then: string,
  action: (viewer: { id: string; email: string }, otherId: string) => Promise<void>,
): Promise<SafetyResult> {
  const user = await requireUser();
  const id = personId.safeParse(otherId);
  const destination = after.safeParse(then);
  if (!id.success || !destination.success) return { error: "That didn't work. Try again." };
  const slow = await slowDown(user.id);
  if (slow) return { error: slow };
  try {
    await action({ id: user.id, email: user.email }, id.data);
  } catch (error) {
    if (error instanceof SafetyError) return { error: error.message };
    throw error;
  }
  redirect(destinations[destination.data]);
}

export async function block(otherId: string, then: string): Promise<SafetyResult> {
  return run(otherId, then, blockPerson);
}

export async function unmatch(otherId: string, then: string): Promise<SafetyResult> {
  return run(otherId, then, unmatchPerson);
}

export async function unblock(otherId: string): Promise<SafetyResult> {
  const user = await requireUser();
  const id = personId.safeParse(otherId);
  if (!id.success) return { error: "That didn't work. Try again." };
  const slow = await slowDown(user.id);
  if (slow) return { error: slow };
  await unblockPerson(user.id, id.data);
  refresh();
  return {};
}

const reportInput = z.object({
  otherId: personId,
  reason: z.enum(REPORT_REASON_VALUES, { error: "Choose what happened." }),
  // Generous here; the data layer applies the real limit after trimming.
  details: z.string().max(5000).default(""),
  messageId: z.uuid().optional(),
});

export async function report(_: SafetyResult, formData: FormData): Promise<SafetyResult> {
  const user = await requireUser();
  const parsed = reportInput.safeParse({
    otherId: formData.get("otherId"),
    reason: formData.get("reason") ?? undefined,
    details: formData.get("details") ?? "",
    messageId: formData.get("messageId") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  // Checked before the daily limit, so fixing a form mistake doesn't use up a report.
  const problem = reportProblem(parsed.data);
  if (problem) return { error: problem };
  const limit = await consumeRateLimit(`reports:${user.id}`, REPORTS_PER_DAY, 86_400);
  if (!limit.allowed) {
    return { error: "You've sent a lot of reports today. Try again tomorrow." };
  }
  try {
    await reportPerson({ id: user.id, email: user.email }, parsed.data.otherId, {
      reason: parsed.data.reason,
      details: parsed.data.details,
      messageId: parsed.data.messageId,
    });
  } catch (error) {
    if (error instanceof SafetyError) return { error: error.message };
    throw error;
  }
  redirect("/safety?reported=1");
}
