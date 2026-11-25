# Architecture Decision Records

Why the system is built the way it is. See [0001](0001-record-architecture-decisions.md) for the format and [0000-template.md](0000-template.md) to add one.

| #                                                            | Decision                                                                             | Status             |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ------------------ |
| [0001](0001-record-architecture-decisions.md)                | Record architecture decisions                                                        | Accepted           |
| [0002](0002-ai-assisted-development-workflow.md)             | AI-assisted development workflow                                                     | Accepted           |
| [0003](0003-web-first-pwa.md)                                | Mobile-first web app (PWA) before native apps                                        | Accepted           |
| [0004](0004-nextjs-on-vercel.md)                             | Next.js (App Router) on Vercel                                                       | Accepted           |
| [0005](0005-neon-postgres-over-supabase.md)                  | Neon Postgres + Drizzle + PostGIS instead of Supabase                                | Accepted           |
| [0006](0006-authentication-better-auth.md)                   | Authentication with Better Auth                                                      | Accepted           |
| [0007](0007-photo-storage-vercel-blob.md)                    | Profile photo storage on Vercel Blob                                                 | Superseded by 0019 |
| [0008](0008-realtime-ably.md)                                | Realtime chat via Ably                                                               | Proposed           |
| [0009](0009-payments-and-fair-monetisation.md)               | Freemium subscriptions with Stripe, fair monetisation                                | Superseded by 0013 |
| [0010](0010-security-baseline.md)                            | Security baseline for Phase 1                                                        | Accepted           |
| [0011](0011-design-system.md)                                | Design system: warm visual identity, tokens shared between Figma and code            | Accepted           |
| [0012](0012-discovery-without-hidden-ranking.md)             | Search-first discovery with no hidden ranking                                        | Accepted           |
| [0013](0013-likes-limits-and-monetisation.md)                | Generous like limits, free filters, convenience-only Premium                         | Accepted           |
| [0014](0014-closure-instead-of-ghosting.md)                  | Closure instead of ghosting, and better first messages                               | Accepted           |
| [0015](0015-sensitive-profile-data-and-filters.md)           | Deep profile fields and filters, including sensitive data                            | Accepted           |
| [0016](0016-database-access-and-migrations.md)               | Database access, migrations and database testing                                     | Accepted           |
| [0017](0017-self-hosted-better-auth-over-neon-managed.md)    | Keep Better Auth self-hosted rather than Neon's managed Better Auth                  | Accepted           |
| [0018](0018-profile-data-location-and-consent.md)            | Storing profiles: coarse location, a consent log and rules in the database           | Accepted           |
| [0019](0019-private-photos-processed-on-the-server.md)       | Private photos, processed on the server before they're stored                        | Accepted           |
| [0020](0020-discover-mutual-visibility-and-demo-profiles.md) | Discover: one mutual visibility rule, coarse distance, rate limits and demo profiles | Accepted           |
| [0021](0021-deeper-filters-and-dealbreakers.md)              | Deeper filters: preferences, mutual dealbreakers and "filter only what you share"    | Accepted           |
| [0022](0022-likes-passes-and-matches.md)                     | Likes, passes and matches                                                            | Accepted           |
| [0023](0023-messaging-between-matches.md)                    | Messaging between matches                                                            | Accepted           |
| [0024](0024-blocking-reporting-and-moderation.md)            | Blocking, unmatching, reporting and moderation                                       | Accepted           |
| [0025](0025-closing-chats-instead-of-ghosting.md)            | Closing chats instead of ghosting: how it works                                      | Accepted           |
