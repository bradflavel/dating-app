# 0005. Neon serverless Postgres (with Drizzle and PostGIS) instead of Supabase

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

The app needs a relational database for users, profiles, likes, matches, messages, reports and subscriptions, plus efficient **geospatial queries** ("profiles within 25 km"). I've used Supabase extensively but I'm at the free plan's limit of two active projects, so a different database platform is a hard requirement.

## Options considered

1. **Supabase.** Ruled out by the project limit. Worth recording what it would have provided: Postgres plus built-in auth, file storage, realtime, row-level security wired to its client libraries, and a polished dashboard.
2. **Neon (serverless Postgres).** Plain Postgres with PostGIS support, scale-to-zero, a free tier, Vercel Marketplace integration, and copy-on-write **database branching** (a database per preview deployment).
3. **PlanetScale / MySQL-family.** Strong scaling story, but weaker geospatial support than PostGIS, and the free tier is no longer generous.
4. **Firebase / Firestore.** Built-in realtime, but a document model is a poor fit for relational data (matches, blocks, reports), and complex filtered queries are awkward.
5. **MongoDB Atlas.** Has geospatial queries, but the same relational-fit concerns.

## Decision

I chose **Neon Postgres** with **PostGIS** for distance queries, accessed through **Drizzle ORM** (type-safe, SQL-like, lightweight, with versioned migrations committed to the repo).

## Consequences

What I give up compared with Supabase, and how I cover each gap:

| Supabase provides                      | Replacement                                                                                           | Cost                                                                                                           |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Auth                                   | Better Auth, storing users in the app's own Postgres ([ADR 0006](0006-authentication-better-auth.md)) | I own the setup and its schema; password reset email needs a provider (Resend)                                 |
| File storage                           | Vercel Blob ([ADR 0007](0007-photo-storage-vercel-blob.md))                                           | Another service and API key                                                                                    |
| Realtime                               | Ably ([ADR 0008](0008-realtime-ably.md))                                                              | Another service and API key                                                                                    |
| Row-level security + browser DB access | All queries go through the app's server, with authorization in one tested layer                       | More server code, but the database is never exposed to the browser, which is arguably a smaller attack surface |
| Studio dashboard                       | Drizzle migrations + Drizzle Studio / Neon console                                                    | Less polished tooling                                                                                          |

Other consequences:

- **Cold starts:** the free tier suspends compute when idle, so the first query after a pause is slower. Acceptable for a portfolio demo and noted for reviewers.
- **Free-tier limits:** small storage and a monthly compute allowance. Photos live in Blob storage, so the database stays small.
- **Portability:** it's standard Postgres, so migrating to RDS, Railway or self-hosted is a `pg_dump` away. I avoid Neon-only features in application code.
- **Serverless connections:** use Neon's serverless driver / pooled connection string to avoid exhausting connections from many short-lived functions.
