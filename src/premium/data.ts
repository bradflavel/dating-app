import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, type Tx } from "@/db/client";
import { premiumSubscriptions } from "@/db/schema";
import { billingConfigured, billingEnv, billingProblems } from "@/env";
import { grantsPremium, PREMIUM_STATUSES } from "./status";
import { billingApi } from "./stripe";

/**
 * Who has Premium (ADR 0028). Every Premium feature asks `hasPremium` on the server, in
 * the same place it enforces its other rules, never the browser.
 */

type Db = ReturnType<typeof getDb> | Tx;

export async function hasPremium(userId: string, db: Db = getDb()): Promise<boolean> {
  const [row] = await db
    .select({ id: premiumSubscriptions.userId })
    .from(premiumSubscriptions)
    .where(
      and(
        eq(premiumSubscriptions.userId, userId),
        inArray(premiumSubscriptions.status, [...PREMIUM_STATUSES]),
      ),
    );
  return Boolean(row);
}

/** This person's subscription, for the Premium page, or null if they've never had one. */
export async function getSubscription(userId: string) {
  const [row] = await getDb()
    .select()
    .from(premiumSubscriptions)
    .where(eq(premiumSubscriptions.userId, userId));
  if (!row) return null;
  return {
    active: grantsPremium(row.status),
    status: row.status,
    renewsOrEndsAt: row.currentPeriodEnd,
    endsAtPeriodEnd: row.cancelAtPeriodEnd,
    customerId: row.stripeCustomerId,
  };
}

export type PremiumPrice = { amount: string; interval: string };
let cachedPrice: { id: string; at: number; value: PremiumPrice } | undefined;

/**
 * The published price, read from Stripe so the page always shows exactly what Checkout
 * will charge. Null if payments aren't set up here or Stripe can't be reached.
 */
export async function premiumPrice(): Promise<PremiumPrice | null> {
  if (!billingConfigured()) {
    const problems = billingProblems();
    // Silent when nothing is set at all (local development); loud when it's set but wrong.
    if (process.env.STRIPE_SECRET_KEY || process.env.STRIPE_PRICE_ID) {
      console.error(`Payments are switched off: ${problems.join("; ")}`);
    }
    return null;
  }
  const id = billingEnv().STRIPE_PRICE_ID;
  if (cachedPrice?.id === id && Date.now() - cachedPrice.at < 10 * 60_000) return cachedPrice.value;
  try {
    const price = await billingApi().price(id);
    if (price.unit_amount === null) return null;
    const value = {
      amount: new Intl.NumberFormat("en-AU", {
        style: "currency",
        currency: price.currency.toUpperCase(),
      }).format(price.unit_amount / 100),
      interval: price.recurring?.interval ?? "month",
    };
    cachedPrice = { id, at: Date.now(), value };
    return value;
  } catch (error) {
    // Stripe's messages never include the full key, so they're safe to log.
    const e = error as { type?: string; code?: string; message?: string };
    console.error(
      `Couldn't read the Premium price from Stripe: ${e.type ?? ""} ${e.code ?? ""} ${e.message ?? String(error)}`,
    );
    return null;
  }
}
