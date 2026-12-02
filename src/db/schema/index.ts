/**
 * Database schema (Drizzle):
 * - auth.ts: Better Auth users, sessions, accounts, verifications, rate limits
 * - profile.ts: profiles, interests catalogue, profile interests, consent log
 * - photo.ts: profile photos (files live in Vercel Blob)
 * - rate-limit.ts: rate limit counters for app features
 * - discovery.ts: deeper Discover filters
 * - likes.ts: likes, passes and matches
 * - chat.ts: messages, closures, busy extensions and saved contact details
 * - safety.ts: blocks, reports and suspended accounts
 * - notify.ts: push subscriptions and sent reminders
 * - premium.ts: Stripe subscriptions, handled webhook events, saved searches and alerts
 * - ops.ts: daily job runs
 *
 * After changing the schema, run `npm run db:generate` to create a migration.
 */
export * from "./auth";
export * from "./profile";
export * from "./photo";
export * from "./rate-limit";
export * from "./discovery";
export * from "./likes";
export * from "./chat";
export * from "./safety";
export * from "./notify";
export * from "./premium";
export * from "./ops";
