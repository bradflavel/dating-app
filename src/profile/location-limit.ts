import "server-only";
import { consumeRateLimit } from "@/rate-limit";
import { TRAVEL_CHANGES_PER_DAY } from "@/premium/travel-grid";

/**
 * How often someone can change where they are, per day (ADR 0031, ADR 0039). Moving again
 * and again is how someone would try to measure where another person lives, so moves are
 * limited, on top of rounded locations, the travel grid and distances shown in steps.
 *
 * - Home: 6 a day. Real people move a few times a day at most.
 * - Travel: its own 12 a day, so trying a few places for a trip doesn't stop someone
 *   updating where they live.
 * - Previews: 100 of each, because there it only gets in the way of testing.
 */
export const HOME_CHANGES_PER_DAY = 6;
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
