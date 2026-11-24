import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { appRateLimits } from "@/db/schema";

/**
 * Fixed-window rate limiting backed by Postgres (ADR 0020). One atomic upsert per call,
 * so concurrent requests from the same person can't slip past the limit, and it works
 * across all server instances without another service.
 */
export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterSeconds: number };

export async function consumeRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const window = sql`make_interval(secs => ${windowSeconds})`;
  const [row] = await getDb()
    .insert(appRateLimits)
    .values({ key, windowStart: sql`now()`, count: 1 })
    .onConflictDoUpdate({
      target: appRateLimits.key,
      set: {
        // A finished window starts again at 1; otherwise count this request.
        count: sql`case when ${appRateLimits.windowStart} + ${window} <= now() then 1 else ${appRateLimits.count} + 1 end`,
        windowStart: sql`case when ${appRateLimits.windowStart} + ${window} <= now() then now() else ${appRateLimits.windowStart} end`,
      },
    })
    .returning({
      count: appRateLimits.count,
      // Measured by the database clock, the same one that started the window.
      retryAfterSeconds: sql<number>`greatest(0, ceil(extract(epoch from ${appRateLimits.windowStart} + ${window} - now())))::int`,
    });
  return {
    allowed: row.count <= limit,
    remaining: Math.max(0, limit - row.count),
    retryAfterSeconds: row.retryAfterSeconds,
  };
}
