import "server-only";
import { consumeRateLimit } from "@/rate-limit";

/**
 * Changes of where someone is, per person per day (ADR 0031, ADR 0039): moving their home
 * location and moving their travel pin share this one budget. Moving again and again is how
 * someone would try to measure where another person lives; real people move a few times a
 * day at most.
 */
export const LOCATION_CHANGES_PER_DAY = 6;

export async function locationChangeAllowed(userId: string): Promise<boolean> {
  const result = await consumeRateLimit(`location:${userId}`, LOCATION_CHANGES_PER_DAY, 86_400);
  return result.allowed;
}
