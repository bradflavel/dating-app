import "server-only";
import { consumeRateLimit, type RateLimitResult } from "@/rate-limit";

/**
 * Discover loads per person per hour: a brake on scraping (ADR 0020), generous for real
 * use. Raised from 120 after the Phase 7e preview test, where normal browsing hit it.
 */
export const SEARCHES_PER_HOUR = 300;

/**
 * Counts one Discover load, unless it's the refresh after a server action (a like, a
 * pass, a view change). Those already have their own limits, and counting them made
 * swiping through people use up "searches" (ADR 0035).
 */
export async function countDiscoverSearch(
  userId: string,
  requestHeaders: Headers,
): Promise<RateLimitResult> {
  if (requestHeaders.has("next-action"))
    return { allowed: true, remaining: SEARCHES_PER_HOUR, retryAfterSeconds: 0 };
  return consumeRateLimit(`discover:${userId}`, SEARCHES_PER_HOUR, 3600);
}
