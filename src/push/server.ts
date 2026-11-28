import "server-only";
import { eq, inArray } from "drizzle-orm";
import { sendNotification, setVapidDetails } from "web-push";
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
  setVapidDetails(site ? `https://${site}` : "https://localhost", publicKey, privateKey);
  return (subscription, payload) =>
    sendNotification(subscription, payload, { TTL: 24 * 60 * 60, timeout: 5000 });
}

const statusOf = (error: unknown) =>
  typeof error === "object" && error !== null && "statusCode" in error
    ? (error as { statusCode: number }).statusCode
    : null;

/**
 * Push services' way of saying "this device was subscribed with a different signing key":
 * FCM answers 403; Apple answers 400 with VapidPkHashMismatch. It happens to a preview's
 * copy of a production subscription, or after keys change.
 */
function wrongKey(error: unknown): boolean {
  const status = statusOf(error);
  if (status === 403) return true;
  const body =
    typeof error === "object" && error !== null && "body" in error
      ? String((error as { body: unknown }).body)
      : "";
  return status === 400 && body.includes("VapidPkHashMismatch");
}

export type PushOutcome = { sent: number; wrongKey: number; failed: number };

/**
 * Sends to every device this person turned notifications on for. One device failing never
 * stops the others, and never fails whatever triggered the notification.
 */
export async function pushTo(userId: string, payload: PushPayload): Promise<PushOutcome> {
  const outcome: PushOutcome = { sent: 0, wrongKey: 0, failed: 0 };
  const send = sender();
  if (!send) return outcome;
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
        outcome.sent += 1;
      } catch (error) {
        const status = statusOf(error);
        // Unsubscribed or expired: forget it.
        if (status === 404 || status === 410) stale.push(s.id);
        // Signed with another environment's keys, or our own keys are wrong. Never
        // delete on this: a wrong key would otherwise wipe everyone's subscriptions.
        else if (wrongKey(error)) outcome.wrongKey += 1;
        else {
          outcome.failed += 1;
          console.error(`Push to a device failed with status ${status ?? "unknown"}`);
        }
      }
    }),
  );
  if (stale.length > 0) {
    await getDb().delete(pushSubscriptions).where(inArray(pushSubscriptions.id, stale));
  }
  return outcome;
}
