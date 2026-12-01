"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/auth/session";
import { billingConfigured, billingEnv } from "@/env";
import { consumeRateLimit } from "@/rate-limit";
import { getSubscription, hasPremium } from "./data";
import { appOrigin } from "./origin";
import { billingApi } from "./stripe";
import { billingEnvironment } from "./sync";
import {
  deleteSavedSearch,
  saveCurrentSearch,
  SearchError,
  setAlerts,
  useSavedSearch,
} from "./searches";
import { PlaceSearchError, searchPlaces, type Place } from "./places";
import { startTravel, stopTravel, TravelError } from "./travel";
import { locationChangeAllowed } from "@/profile/location-limit";
import { FilterNotAllowedError } from "@/discovery/filters";

/**
 * Starting and managing Premium (ADR 0028), travel mode (ADR 0029), and saved searches
 * and alerts (ADR 0030). Both send the person to a page Stripe hosts,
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

/** Travel and saved-search changes, per person per hour. Plenty for real use. */
const PREMIUM_CHANGES_PER_HOUR = 60;

async function tooManyChanges(userId: string): Promise<boolean> {
  const limit = await consumeRateLimit(`premium:${userId}`, PREMIUM_CHANGES_PER_HOUR, 3600);
  return !limit.allowed;
}

const slowDown = { error: "That's a lot of changes. Try again in a while." };

const pinSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export type TravelResult = { error?: string; label?: string };

/**
 * Travel to where the pin is (ADR 0039), with its own daily limit. `chosenName` is the
 * place picked from search, which the server checks before using.
 */
export async function travelTo(
  pin: { lat: number; lng: number },
  chosenName?: string,
): Promise<TravelResult> {
  const user = await requireUser();
  const parsed = pinSchema.safeParse(pin);
  const name = typeof chosenName === "string" ? chosenName.slice(0, 80) : undefined;
  if (!parsed.success) return { error: "Drop the pin somewhere on the map." };
  if (await tooManyChanges(user.id)) return slowDown;
  // Checked before spending the day's location budget; startTravel checks again.
  if (!(await hasPremium(user.id))) return { error: "Travel mode comes with Premium." };
  if (!(await locationChangeAllowed(user.id, "travel"))) {
    return { error: "You've moved your travel pin a lot today. Try again tomorrow." };
  }
  try {
    const place = await startTravel(user.id, parsed.data, name);
    refresh();
    return { label: place.label };
  } catch (error) {
    if (error instanceof TravelError) return { error: error.message };
    throw error;
  }
}

export type PlaceSearchResult = { error?: string; places?: Place[] };

/** Finds places for the travel map. Searches go through this server, never the browser. */
export async function findTravelPlaces(query: string): Promise<PlaceSearchResult> {
  const user = await requireUser();
  if (typeof query !== "string" || query.length > 200) return { places: [] };
  // Lookups, not searches: typing with pauses can send several. Enough for normal typing,
  // and a brake on anyone scripting it.
  const limit = await consumeRateLimit(`place-search:${user.id}`, 200, 3600);
  if (!limit.allowed) return { error: "That's a lot of searching. Try again in a while." };
  try {
    return { places: await searchPlaces(query) };
  } catch (error) {
    if (error instanceof PlaceSearchError) return { error: error.message };
    throw error;
  }
}

export async function endTravel(): Promise<BillingResult> {
  const user = await requireUser();
  if (await tooManyChanges(user.id)) return slowDown;
  await stopTravel(user.id);
  refresh();
  return {};
}

export type SearchResult = { error?: string; message?: string };

async function searchAction(run: () => Promise<string | void>): Promise<SearchResult> {
  try {
    const message = await run();
    refresh();
    return message ? { message } : {};
  } catch (error) {
    if (error instanceof SearchError || error instanceof FilterNotAllowedError) {
      return { error: error.message };
    }
    throw error;
  }
}

const searchId = z.uuid();

export async function saveSearch(name: string): Promise<SearchResult> {
  const user = await requireUser();
  if (await tooManyChanges(user.id)) return slowDown;
  if (typeof name !== "string") return { error: "Give the search a name." };
  return searchAction(() => saveCurrentSearch(user.id, name));
}

export async function applySearch(id: string): Promise<SearchResult> {
  const user = await requireUser();
  if (!searchId.safeParse(id).success) return { error: "That search doesn't exist any more." };
  if (!(await consumeRateLimit(`filters:${user.id}`, 60, 3600)).allowed) {
    return { error: "You've changed your filters a lot recently. Try again later." };
  }
  return searchAction(async () => {
    const { skipped } = await useSavedSearch(user.id, id);
    if (skipped > 0) {
      return `Search applied. ${skipped} filter${skipped === 1 ? " was" : "s were"} left out because your own answers have changed.`;
    }
    return "Search applied. Discover now uses it.";
  });
}

export async function removeSearch(id: string): Promise<SearchResult> {
  const user = await requireUser();
  if (await tooManyChanges(user.id)) return slowDown;
  if (!searchId.safeParse(id).success) return {};
  return searchAction(() => deleteSavedSearch(user.id, id));
}

export async function toggleAlerts(on: boolean): Promise<SearchResult> {
  const user = await requireUser();
  if (await tooManyChanges(user.id)) return slowDown;
  return searchAction(() => setAlerts(user.id, on === true));
}
