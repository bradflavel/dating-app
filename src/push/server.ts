import "server-only";
import { eq, inArray } from "drizzle-orm";
import webpush from "web-push";
import { getDb } from "@/db/client";
import { pushSubscriptions } from "@/db/schema";
import { isPushEndpoint } from "./endpoints";

/**
 * Web push (ADR 0026). Notifications are encrypted for each device by the browser's own
 * keys, and carry only a short line ("Maya sent you a message"), never message text, so
 * nothing private shows on a lock screen.
 *
 * Production and previews use different signing keys. A preview's database starts with a
 * copy of production's subscriptions, but push services reject them with the preview's
 * keys, so a preview can never notify a production device.
 */
export type PushPayload = { title: string; body: string; url: string; tag: string };

type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
type Sender = (subscription: Subscription, payload: string) => Promise<unknown>;
let testSender: Sender | undefined;

/** Test helper: capture pushes instead of sending them (or reset with undefined). */
export function setPushSenderForTests(next: Sender | undefined): void {
  testSender = next;
}

export function vapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

function sender(): Sender | null {
  if (testSender) return testSender;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  // Push services use this to contact the sender about problems; the site is enough.
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  webpush.setVapidDetails(site ? `https://${site}` : "https://localhost", publicKey, privateKey);
  return (subscription, payload) =>
    webpush.sendNotification(subscription, payload, { TTL: 24 * 60 * 60, timeout: 5000 });
}

const statusOf = (error: unknown) =>
  typeof error === "object" && error !== null && "statusCode" in error
    ? (error as { statusCode: number }).statusCode
    : null;

/** Sends to every device this person turned notifications on for. */
export async function pushTo(userId: string, payload: PushPayload): Promise<void> {
  const send = sender();
  if (!send) return;
  const subscriptions = await getDb()
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId));
  const stale: string[] = [];
  await Promise.all(
    subscriptions.map(async (s) => {
      // Re-checked here too, in case a bad endpoint ever reached the table.
      if (!isPushEndpoint(s.endpoint)) return stale.push(s.id);
      try {
        await send(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
        );
      } catch (error) {
        const status = statusOf(error);
        // Unsubscribed or expired: forget it.
        if (status === 404 || status === 410) stale.push(s.id);
        // Signed with another environment's keys (a preview's copy of a production
        // subscription), or our own keys are wrong. Never delete on this: a wrong key
        // would otherwise wipe everyone's subscriptions.
        else if (status === 403) return;
        else throw error;
      }
    }),
  );
  if (stale.length > 0) {
    await getDb().delete(pushSubscriptions).where(inArray(pushSubscriptions.id, stale));
  }
}
