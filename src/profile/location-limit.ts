import "server-only";
import { consumeRateLimit } from "@/rate-limit";
import { TRAVEL_CHANGES_PER_DAY } from "@/premium/travel-grid";

/**
 * How often someone can change where they are, per day (ADR 0031, ADR 0039). Moving again
 * and again is how someone would try to measure where another person lives, so moves are
 * limited, on top of rounded locations, the travel grid and distances shown in steps.
 *
 * - Your location (from your phone): 30 a day, enough to update every few kilometres on a
 *   long drive.
 * - Travel: its own 30 a day.
 * - Previews: 100 of each, because there it only gets in the way of testing.
 *
 * The limit only slows someone down. What bounds how much they can ever learn is the fixed
 * private offset and ~1 km rounding (ADR 0031): even unlimited moves only find a point
 * 400–1,000 m from the real one.
 */
export const HOME_CHANGES_PER_DAY = 30;
const PREVIEW_CHANGES_PER_DAY = 100;

export function locationChangeLimit(kind: "home" | "travel"): number {
  if (process.env.VERCEL_ENV === "preview") return PREVIEW_CHANGES_PER_DAY;
  return kind === "home" ? HOME_CHANGES_PER_DAY : TRAVEL_CHANGES_PER_DAY;
}

export async function locationChangeAllowed(
  userId: string,
  kind: "home" | "travel",
): Promise<boolean> {
  const key = `${kind === "home" ? "location" : "travel"}:${userId}`;
  const result = await consumeRateLimit(key, locationChangeLimit(kind), 86_400);
  return result.allowed;
}
