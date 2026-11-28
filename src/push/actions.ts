"use server";
import { z } from "zod";
import { requireUser } from "@/auth/session";
import { consumeRateLimit } from "@/rate-limit";
import { PushSubscriptionError, removeSubscription, saveSubscription } from "./data";
import { pushTo } from "./server";

export type PushResult = { error?: string };

const key = z
  .string()
  .regex(/^[A-Za-z0-9_-]+=*$/)
  .max(200);
const subscription = z.object({
  endpoint: z.string().max(1000),
  keys: z.object({ p256dh: key, auth: key }),
});

export async function turnOnPush(input: unknown): Promise<PushResult> {
  const user = await requireUser();
  const parsed = subscription.safeParse(input);
  if (!parsed.success) return { error: "That didn't work. Try again." };
  const limit = await consumeRateLimit(`push:${user.id}`, 20, 3600);
  if (!limit.allowed) return { error: "Try again in a little while." };
  try {
    await saveSubscription(user.id, parsed.data);
  } catch (error) {
    if (error instanceof PushSubscriptionError) return { error: error.message };
    throw error;
  }
  return {};
}

export async function turnOffPush(endpoint: string): Promise<PushResult> {
  const user = await requireUser();
  if (!z.string().max(1000).safeParse(endpoint).success) return {};
  await removeSubscription(user.id, endpoint);
  return {};
}

export async function sendTestPush(): Promise<PushResult> {
  const user = await requireUser();
  const limit = await consumeRateLimit(`push-test:${user.id}`, 5, 3600);
  if (!limit.allowed) return { error: "That's enough tests for now. Try again later." };
  const outcome = await pushTo(user.id, {
    title: "Notifications are on",
    body: "This is how messages, matches and reminders will reach you.",
    url: "/home",
    tag: "test",
  });
  if (outcome.sent > 0) return {};
  if (outcome.wrongKey > 0) {
    return {
      error:
        "This device's notifications were set up by another version of the app. Turn notifications off, then on again, to fix it.",
    };
  }
  if (outcome.failed > 0) return { error: "That didn't reach your device. Try again later." };
  return { error: "Notifications aren't on for any of your devices yet." };
}
