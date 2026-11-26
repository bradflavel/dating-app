import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { profiles } from "@/db/schema";
import { travelCity, type TravelCity } from "./cities";
import { hasPremium } from "./data";

/**
 * Travel mode (Premium, ADR 0029): search, and be found, in another city before you get
 * there. Starting needs Premium; stopping never does. Discover only uses the travel city
 * while Premium is active (src/discovery/data.ts), so a lapsed subscription takes people
 * home without anything else having to run.
 */

export class TravelError extends Error {}

export async function startTravel(userId: string, cityKey: string): Promise<void> {
  const city = travelCity(cityKey);
  if (!city) throw new TravelError("Choose a city from the list.");
  if (!(await hasPremium(userId))) throw new TravelError("Travel mode comes with Premium.");
  await getDb()
    .update(profiles)
    .set({
      travelCity: city.key,
      travelLocation: sql`ST_SetSRID(ST_MakePoint(${city.lng}, ${city.lat}), 4326)`,
    })
    .where(eq(profiles.userId, userId));
}

export async function stopTravel(userId: string): Promise<void> {
  await getDb()
    .update(profiles)
    .set({ travelCity: null, travelLocation: null })
    .where(eq(profiles.userId, userId));
}

/** The chosen city, and whether it's in use (it isn't without Premium). */
export async function getTravel(
  userId: string,
): Promise<{ city: TravelCity | null; active: boolean }> {
  const [[row], premium] = await Promise.all([
    getDb().select({ key: profiles.travelCity }).from(profiles).where(eq(profiles.userId, userId)),
    hasPremium(userId),
  ]);
  const city = row?.key ? (travelCity(row.key) ?? null) : null;
  return { city, active: Boolean(city) && premium };
}
