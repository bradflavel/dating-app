import "server-only";
import { eq, sql } from "drizzle-orm";
import type Stripe from "stripe";
import { getDb, type Tx } from "@/db/client";
import { premiumSubscriptions, stripeEvents, users } from "@/db/schema";
import { grantsPremium } from "./status";
import { billingApi } from "./stripe";

/**
 * Keeping each person's Premium in step with Stripe (ADR 0028).
 *
 * Whatever prompts a sync (a signed webhook, returning from Checkout, the daily job), the
 * app fetches the subscription from Stripe itself and stores what Stripe says now. So the
 * browser can never claim Premium, events can arrive in any order or more than once, and
 * a missed event is fixed by the next sync. Syncs for one person run one at a time, each
 * fetching after the previous one finished, so an older answer never overwrites a newer.
 *
 * Previews share production's Stripe test account, and start with a copy of production's
 * people. Every subscription is tagged with the environment that created it, and each
 * environment ignores the others', so a preview checkout can't give anyone Premium in
 * production.
 */

export const billingEnvironment = () => process.env.VERCEL_ENV ?? "local";

/** What the app stores about a subscription, read from Stripe's own record. */
export function recordFrom(sub: Stripe.Subscription) {
  const userId = sub.metadata?.userId;
  const environment = sub.metadata?.environment;
  if (!userId || !environment) return null;
  // Premium is one price, so one item. Its period is the subscription's.
  const periodEnd = Math.max(0, ...sub.items.data.map((i) => i.current_period_end)) || sub.created;
  // Stripe marks a cancellation either way: the older cancel_at_period_end flag, or (from
  // the customer portal on newer accounts) a cancel_at date. Both mean "ends, won't renew".
  const cancelAt = sub.cancel_at ?? null;
  const ends = sub.cancel_at_period_end || cancelAt !== null;
  return {
    userId,
    environment,
    row: {
      userId,
      stripeCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
      stripeSubscriptionId: sub.id,
      status: sub.status,
      // When it renews, or when it ends if it's been cancelled (whichever comes first).
      currentPeriodEnd: new Date(Math.min(periodEnd, cancelAt ?? periodEnd) * 1000),
      cancelAtPeriodEnd: ends,
      stripeCreatedAt: new Date(sub.created * 1000),
    },
  };
}

type Row = NonNullable<ReturnType<typeof recordFrom>>["row"];

/**
 * Whether an incoming subscription should replace the one stored. The same subscription
 * always does. A different one (someone subscribed again) replaces it unless the stored
 * one still gives Premium and the new one doesn't, or both are alike and it's older.
 */
export function replaces(stored: Row | undefined, incoming: Row): boolean {
  if (!stored || stored.stripeSubscriptionId === incoming.stripeSubscriptionId) return true;
  const storedGrants = grantsPremium(stored.status);
  const incomingGrants = grantsPremium(incoming.status);
  if (storedGrants !== incomingGrants) return incomingGrants;
  return incoming.stripeCreatedAt >= stored.stripeCreatedAt;
}

/** Holds this person's sync lock until the transaction ends. */
async function lockPerson(tx: Tx, userId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`premium:${userId}`}, 0))`);
}

/**
 * Fetches one subscription from Stripe and stores it for this person. Returns false, and
 * changes nothing, if Stripe says it belongs to someone else or another environment.
 */
async function syncIn(tx: Tx, userId: string, subscriptionId: string): Promise<boolean> {
  await lockPerson(tx, userId);
  const [person] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId));
  if (!person) return false;
  const record = recordFrom(await billingApi().subscription(subscriptionId));
  if (!record || record.userId !== userId || record.environment !== billingEnvironment()) {
    return false;
  }
  const [stored] = await tx
    .select()
    .from(premiumSubscriptions)
    .where(eq(premiumSubscriptions.userId, userId));
  if (!replaces(stored, record.row)) return false;
  await tx
    .insert(premiumSubscriptions)
    .values(record.row)
    .onConflictDoUpdate({
      target: premiumSubscriptions.userId,
      set: { ...record.row, syncedAt: sql`now()` },
    });
  return true;
}

export function syncSubscription(userId: string, subscriptionId: string): Promise<boolean> {
  return getDb().transaction((tx) => syncIn(tx, userId, subscriptionId));
}

/** Which person and subscription an event is about, if it's one the app cares about. */
export function subjectOf(event: Stripe.Event): { userId: string; subscriptionId: string } | null {
  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    if (session.mode !== "subscription" || !session.subscription) return null;
    if (session.metadata?.environment !== billingEnvironment()) return null;
    const userId = session.client_reference_id;
    const subscriptionId =
      typeof session.subscription === "string" ? session.subscription : session.subscription.id;
    return userId ? { userId, subscriptionId } : null;
  }
  if (
    event.type === "customer.subscription.created" ||
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    const sub = event.data.object;
    if (sub.metadata?.environment !== billingEnvironment() || !sub.metadata.userId) return null;
    return { userId: sub.metadata.userId, subscriptionId: sub.id };
  }
  return null;
}

/**
 * Handles a verified webhook event, once. The event id is recorded in the same
 * transaction as the sync, so if the sync fails, neither is saved and Stripe's retry
 * runs it again; if it succeeds, a redelivery is skipped.
 */
export async function handleStripeEvent(
  event: Stripe.Event,
): Promise<"handled" | "duplicate" | "ignored"> {
  const subject = subjectOf(event);
  if (!subject) return "ignored";
  return getDb().transaction(async (tx) => {
    const [fresh] = await tx
      .insert(stripeEvents)
      .values({ id: event.id, type: event.type })
      .onConflictDoNothing()
      .returning({ id: stripeEvents.id });
    if (!fresh) return "duplicate";
    await syncIn(tx, subject.userId, subject.subscriptionId);
    return "handled";
  });
}

/**
 * After Checkout: confirms the session with Stripe and syncs its subscription, so Premium
 * starts straight away even where webhooks can't reach (previews are behind Vercel's
 * login). The session must be this person's, from this environment.
 */
export async function syncCheckout(userId: string, sessionId: string): Promise<boolean> {
  const session = await billingApi().checkoutSession(sessionId);
  if (
    session.client_reference_id !== userId ||
    session.metadata?.environment !== billingEnvironment() ||
    session.mode !== "subscription" ||
    !session.subscription
  ) {
    return false;
  }
  const subscriptionId =
    typeof session.subscription === "string" ? session.subscription : session.subscription.id;
  return syncSubscription(userId, subscriptionId);
}

/** Re-reads this person's stored subscription from Stripe (after managing it, say). */
export async function refreshPremium(userId: string): Promise<void> {
  const [row] = await getDb()
    .select({ id: premiumSubscriptions.stripeSubscriptionId })
    .from(premiumSubscriptions)
    .where(eq(premiumSubscriptions.userId, userId));
  if (row) await syncSubscription(userId, row.id);
}

/**
 * The Premium page's copy of the subscription, re-read from Stripe first if it's more
 * than a minute old. So changes made in Stripe's portal show up even if the person comes
 * back with the browser's back button instead of the portal's return link, or a webhook
 * is late. If Stripe can't be reached, the stored copy is used.
 */
export async function freshenSubscription(userId: string): Promise<void> {
  const [row] = await getDb()
    .select({ id: premiumSubscriptions.stripeSubscriptionId })
    .from(premiumSubscriptions)
    .where(
      sql`${premiumSubscriptions.userId} = ${userId} and ${premiumSubscriptions.syncedAt} < now() - interval '1 minute'`,
    );
  if (!row) return;
  try {
    await syncSubscription(userId, row.id);
  } catch (error) {
    console.error(`Couldn't refresh a subscription from Stripe: ${String(error)}`);
  }
}

/**
 * The daily job's safety net: subscriptions stored as current whose paid period has
 * passed are re-read, in case a renewal or cancellation webhook never arrived.
 */
export async function refreshLapsed(): Promise<number> {
  const rows = await getDb()
    .select({
      userId: premiumSubscriptions.userId,
      id: premiumSubscriptions.stripeSubscriptionId,
    })
    .from(premiumSubscriptions)
    .where(
      sql`${premiumSubscriptions.currentPeriodEnd} < now() and ${premiumSubscriptions.status} in ('active', 'trialing', 'past_due')`,
    );
  for (const row of rows) await syncSubscription(row.userId, row.id);
  return rows.length;
}
