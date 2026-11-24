/**
 * Database schema (Drizzle). Tables are added per feature:
 * - auth.ts: Better Auth users, sessions, accounts, verifications, rate limits
 * - Phase 3 / feat/onboarding: profiles, interests, consent records (ADR 0015)
 *
 * After changing the schema, run `npm run db:generate` to create a migration.
 */
export * from "./auth";
