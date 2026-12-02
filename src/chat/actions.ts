"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/auth/session";
import { consumeRateLimit } from "@/rate-limit";
import { ClosureError, closePolitely, dismissClosureNotice, markBusy } from "./closure";
import { InvalidMessageError, NotMatchedError, sendMessage, type MessageInput } from "./data";
import { MAX_MESSAGE_LENGTH, MESSAGES_PER_MINUTE } from "./options";
import { CONTACT_KINDS } from "@/contacts/options";

export type SendResult = { error?: string };

const input = z.object({
  otherId: z.string().min(1).max(100),
  // Generous here; the data layer applies the real rules after normalising whitespace.
  body: z.string().max(MAX_MESSAGE_LENGTH * 2),
});

export async function send(otherId: string, body: string): Promise<SendResult> {
  const parsed = input.safeParse({ otherId, body });
  if (!parsed.success) return { error: "That message couldn't be sent." };
  return deliver(parsed.data.otherId, parsed.data.body);
}

const shareInput = z.object({
  otherId: z.string().min(1).max(100),
  kind: z.enum(CONTACT_KINDS),
});

/**
 * Shares one of your saved contact details as a card (ADR 0040). Only the app is sent
 * from the browser; the handle or number comes from what you saved.
 */
export async function shareContact(otherId: string, kind: string): Promise<SendResult> {
  const parsed = shareInput.safeParse({ otherId, kind });
  if (!parsed.success) return { error: "That couldn't be shared." };
  return deliver(parsed.data.otherId, { contact: parsed.data.kind });
}

async function deliver(otherId: string, message: MessageInput): Promise<SendResult> {
  const user = await requireUser();
  const limit = await consumeRateLimit(`messages:${user.id}`, MESSAGES_PER_MINUTE, 60);
  if (!limit.allowed)
    return { error: "You're sending messages very quickly. Try again in a minute." };
  try {
    await sendMessage({ id: user.id, email: user.email }, otherId, message);
  } catch (error) {
    if (error instanceof InvalidMessageError || error instanceof NotMatchedError) {
      return { error: error.message };
    }
    throw error;
  }
  refresh();
  return {};
}

const closeInput = z.object({
  otherId: z.string().min(1).max(100),
  message: z.coerce.number().int().min(0),
});

/** "I'm busy this week" (ADR 0025). */
export async function sayBusy(otherId: string): Promise<SendResult> {
  const user = await requireUser();
  if (!z.string().min(1).max(100).safeParse(otherId).success) {
    return { error: "That didn't work. Try again." };
  }
  try {
    await markBusy(user.id, otherId);
  } catch (error) {
    if (error instanceof ClosureError) return { error: error.message };
    throw error;
  }
  refresh();
  return {};
}

/** Closes a chat politely with one of the preset messages, then goes back to Chats. */
export async function closeChat(_: SendResult, formData: FormData): Promise<SendResult> {
  const user = await requireUser();
  const input = closeInput.safeParse({
    otherId: formData.get("otherId"),
    message: formData.get("message"),
  });
  if (!input.success) return { error: "Choose a closing message." };
  try {
    await closePolitely(user.id, input.data.otherId, input.data.message);
  } catch (error) {
    if (error instanceof ClosureError) return { error: error.message };
    throw error;
  }
  redirect("/chats");
}

export async function dismissNotice(closureId: string): Promise<void> {
  const user = await requireUser();
  if (!z.uuid().safeParse(closureId).success) return;
  await dismissClosureNotice(user.id, closureId);
  refresh();
}
