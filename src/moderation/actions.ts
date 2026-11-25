"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireModerator } from "./access";
import { dismissReport, liftSuspension, suspendAccount } from "./data";

/**
 * Moderator actions (ADR 0024). Each one checks the moderator itself: a server action can
 * be called directly, so hiding the buttons isn't enough.
 */
const note = z.string().trim().max(500).default("");

const decision = z.object({
  reportId: z.uuid(),
  reportedId: z.string().min(1).max(100),
  note,
});

export async function dismiss(formData: FormData): Promise<void> {
  const moderator = await requireModerator();
  const input = decision.safeParse(Object.fromEntries(formData));
  if (!input.success) return;
  await dismissReport(input.data.reportId, moderator.email, input.data.note);
  refresh();
}

export async function suspend(formData: FormData): Promise<void> {
  const moderator = await requireModerator();
  const input = decision.safeParse(Object.fromEntries(formData));
  if (!input.success) return;
  await suspendAccount(input.data.reportedId, moderator.email, input.data.note);
  refresh();
}

export async function lift(formData: FormData): Promise<void> {
  await requireModerator();
  const input = z
    .object({ userId: z.string().min(1).max(100) })
    .safeParse(Object.fromEntries(formData));
  if (!input.success) return;
  await liftSuspension(input.data.userId);
  refresh();
}
