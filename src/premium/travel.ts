import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { profiles } from "@/db/schema";
import { hasPremium } from "./data";
import { confirmedName, placeName, snapToGrid } from "./places";

/**
 * Travel mode (Premium, ADR 0029, ADR 0039): search, and be found, somewhere else before
 * you get there. Starting needs Premium; stopping never does. Discover only uses the
 * travel point while Premium is active (src/discovery/data.ts), so a lapsed subscription
 * takes people home without anything else having to run.
 */

export class TravelError extends Error {}

/** Shown as "Visiting …" when the point isn't in any named place, out at sea say. */
export const UNNAMED_PLACE = "a spot on the map";

export type TravelPlace = { label: string; lat: number; lng: number };

/**
 * Travel to the place a pin was dropped. The point is snapped to the travel grid, and its
 * name is looked up here, never taken from the browser.
 */
export async function startTravel(
  userId: string,
  pin: { lat: number; lng: number },
  /** The name of a place chosen from search; only used if it checks out near the pin. */
  chosenName?: string,
): Promise<TravelPlace> {
  if (
    !Number.isFinite(pin.lat) ||
    !Number.isFinite(pin.lng) ||
    Math.abs(pin.lat) > 90 ||
    Math.abs(pin.lng) > 180
  ) {
    throw new TravelError("Drop the pin somewhere on the map.");
  }
  if (!(await hasPremium(userId))) throw new TravelError("Travel mode comes with Premium.");
  const point = snapToGrid(pin.lat, pin.lng);
  const label =
    (chosenName ? await confirmedName(chosenName, point) : null) ??
    (await placeName(point.lat, point.lng)) ??
    UNNAMED_PLACE;
  await getDb()
    .update(profiles)
    .set({
      travelCity: label,
      travelLocation: sql`ST_SetSRID(ST_MakePoint(${point.lng}, ${point.lat}), 4326)`,
    })
    .where(eq(profiles.userId, userId));
  return { label, ...point };
}

export async function stopTravel(userId: string): Promise<void> {
  await getDb()
    .update(profiles)
    .set({ travelCity: null, travelLocation: null })
    .where(eq(profiles.userId, userId));
}

/** Where someone is travelling, and whether it's in use (it isn't without Premium). */
export async function getTravel(
  userId: string,
): Promise<{ place: TravelPlace | null; active: boolean }> {
  const [[row], premium] = await Promise.all([
    getDb()
      .select({ label: profiles.travelCity, point: profiles.travelLocation })
      .from(profiles)
      .where(eq(profiles.userId, userId)),
    hasPremium(userId),
  ]);
  const place =
    row?.label && row.point ? { label: row.label, lat: row.point.y, lng: row.point.x } : null;
  return { place, active: Boolean(place) && premium };
}

/** Someone's own rounded location and when it was last set, for their Location page. */
export async function homeLocation(
  userId: string,
): Promise<{ lat: number; lng: number; updatedAt: Date | null } | null> {
  const [row] = await getDb()
    .select({ point: profiles.location, updatedAt: profiles.locationUpdatedAt })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  return row?.point ? { lat: row.point.y, lng: row.point.x, updatedAt: row.updatedAt } : null;
}
