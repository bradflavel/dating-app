import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { pushSubscriptions } from "@/db/schema";
import { isPushEndpoint } from "./endpoints";

/** A browser's push subscription, as `PushSubscription.toJSON()` gives it. */
export type DeviceSubscription = { endpoint: string; keys: { p256dh: string; auth: string } };

export class PushSubscriptionError extends Error {}

/** Phones, tablets and browsers one person can get notifications on. */
export const MAX_DEVICES = 10;

/**
 * Saves this device for this person (ADR 0026). One browser has one subscription, so if
 * someone else signs in on the same device, it moves to them: notifications follow
 * whoever is signed in, never the previous person.
 */
export async function saveSubscription(userId: string, sub: DeviceSubscription): Promise<void> {
  if (!isPushEndpoint(sub.endpoint)) {
    throw new PushSubscriptionError("This browser's notification service isn't supported.");
  }
  await getDb()
    .insert(pushSubscriptions)
    .values({ userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    });
  // Keep each person's most recent devices only, so one account can't make every
  // notification fan out to hundreds of endpoints.
  await getDb().execute(sql`
    delete from ${pushSubscriptions} where user_id = ${userId} and id not in (
      select id from ${pushSubscriptions} where user_id = ${userId}
      order by created_at desc limit ${MAX_DEVICES})`);
}

/** Removes one of this person's own devices. Someone else's endpoint is never touched. */
export async function removeSubscription(userId: string, endpoint: string): Promise<void> {
  await getDb()
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
}
