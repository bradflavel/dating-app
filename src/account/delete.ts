import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { appRateLimits, photos, premiumSubscriptions, users } from "@/db/schema";
import { billingConfigured } from "@/env";
import { photoPath } from "@/photos/data";
import { PHOTO_VARIANTS } from "@/photos/limits";
import { photoStorage } from "@/photos/storage";
import { billingApi } from "@/premium/stripe";
import { billingEnvironment } from "@/premium/sync";

/**
 * Deleting an account (ADR 0032). In this order, so nothing is left half done in a way
 * that matters:
 *
 * 1. Premium is cancelled in Stripe straight away, and in production the Stripe customer
 *    is deleted too (their email and saved card). If Stripe can't be reached, nothing is
 *    deleted: an account must never disappear while still being charged.
 * 2. Photo files are deleted. If storage can't be reached, the daily clean-up deletes the
 *    files later, because no record will point to them.
 * 3. The account row is deleted, which deletes everything that belongs to it: profile,
 *    photos, likes, matches, messages, filters, saved searches, devices and Premium.
 *
 * Kept on purpose: reports (evidence, deleted a year after they're resolved) and
 * suspensions (so a suspended person can't simply start again with the same email).
 */

export class AccountDeletionError extends Error {}

const isMissing = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code?: unknown }).code === "resource_missing";

async function endPremium(userId: string): Promise<void> {
  const [row] = await getDb()
    .select({
      subscriptionId: premiumSubscriptions.stripeSubscriptionId,
      customerId: premiumSubscriptions.stripeCustomerId,
    })
    .from(premiumSubscriptions)
    .where(eq(premiumSubscriptions.userId, userId));
  // No payments are taken where Stripe isn't set up, so there's nothing to cancel there.
  if (!row || !billingConfigured()) return;
  const api = billingApi();
  try {
    const subscription = await api.subscription(row.subscriptionId).catch((error: unknown) => {
      if (isMissing(error)) return null;
      throw error;
    });
    // Only this environment's own subscription: a preview's database holds copies of
    // production's, which a preview must never cancel.
    const ours = subscription?.metadata?.environment === billingEnvironment();
    if (subscription && ours && !["canceled", "incomplete_expired"].includes(subscription.status)) {
      await api.cancelSubscription(row.subscriptionId);
    }
    if (billingEnvironment() === "production") {
      await api.deleteCustomer(row.customerId).catch((error: unknown) => {
        if (!isMissing(error)) throw error;
      });
    }
  } catch {
    throw new AccountDeletionError(
      "We couldn't cancel your Premium subscription, so nothing has been deleted. Please try again in a few minutes.",
    );
  }
}

export async function deleteAccount(userId: string): Promise<void> {
  await endPremium(userId);

  const files = (
    await getDb().select({ id: photos.id }).from(photos).where(eq(photos.userId, userId))
  ).flatMap((p) => PHOTO_VARIANTS.map((v) => photoPath(p.id, v)));
  if (files.length > 0) {
    await photoStorage()
      .delete(files)
      .catch(() =>
        console.error("Couldn't delete some photo files; the daily clean-up will remove them"),
      );
  }

  await getDb().transaction(async (tx) => {
    // Rate-limit counters are keyed "<what>:<user id>"; nothing else points to them.
    await tx
      .delete(appRateLimits)
      .where(sql`right(${appRateLimits.key}, ${userId.length + 1}) = ${`:${userId}`}`);
    await tx.delete(users).where(eq(users.id, userId));
  });
}
