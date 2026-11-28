"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/auth/session";
import { billingConfigured, billingEnv } from "@/env";
import { consumeRateLimit } from "@/rate-limit";
import { getSubscription } from "./data";
import { appOrigin } from "./origin";
import { billingApi } from "./stripe";
import { billingEnvironment } from "./sync";
import { startTravel, stopTravel, TravelError } from "./travel";

/**
 * Starting and managing Premium (ADR 0028), and travel mode (ADR 0029). Both send the person to a page Stripe hosts,
 * so card details never touch this app. Nothing here grants Premium: that only happens
 * when the app reads the finished subscription back from Stripe.
 */
export type BillingResult = { error?: string };

const unavailable = { error: "Payments aren't available right now. Try again later." };

async function allowed(userId: string) {
  return (await consumeRateLimit(`billing:${userId}`, 10, 600)).allowed;
}

export async function startCheckout(): Promise<BillingResult> {
  const user = await requireUser();
  if (!billingConfigured()) return unavailable;
  if (!(await allowed(user.id)))
    return { error: "Slow down a little. Try again in a few minutes." };
  const existing = await getSubscription(user.id);
  if (existing?.active) redirect("/premium");

  const origin = await appOrigin();
  const tags = { userId: user.id, environment: billingEnvironment() };
  let url: string | null;
  try {
    ({ url } = await billingApi().createCheckout({
      mode: "subscription",
      line_items: [{ price: billingEnv().STRIPE_PRICE_ID, quantity: 1 }],
      client_reference_id: user.id,
      // Someone who had Premium before keeps the same Stripe customer and history.
      ...(existing ? { customer: existing.customerId } : { customer_email: user.email }),
      metadata: tags,
      subscription_data: { metadata: tags },
      success_url: `${origin}/premium/return?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/premium`,
    }));
  } catch {
    return unavailable;
  }
  if (!url) return unavailable;
  redirect(url);
}

export async function manageSubscription(): Promise<BillingResult> {
  const user = await requireUser();
  if (!billingConfigured()) return unavailable;
  if (!(await allowed(user.id)))
    return { error: "Slow down a little. Try again in a few minutes." };
  const existing = await getSubscription(user.id);
  if (!existing) redirect("/premium");
  let url: string;
  try {
    ({ url } = await billingApi().createPortal(
      existing.customerId,
      `${await appOrigin()}/premium/return`,
    ));
  } catch {
    return unavailable;
  }
  redirect(url);
}

const cityKey = z.string().min(1).max(50);

export async function chooseTravelCity(key: string): Promise<BillingResult> {
  const user = await requireUser();
  if (!cityKey.safeParse(key).success) return { error: "Choose a city from the list." };
  try {
    await startTravel(user.id, key);
  } catch (error) {
    if (error instanceof TravelError) return { error: error.message };
    throw error;
  }
  refresh();
  return {};
}

export async function endTravel(): Promise<BillingResult> {
  const user = await requireUser();
  await stopTravel(user.id);
  refresh();
  return {};
}
