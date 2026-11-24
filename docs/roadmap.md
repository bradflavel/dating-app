# Roadmap

Each phase is delivered as one or more pull requests from `feat/*` branches, each with a Vercel preview deployment.

| Phase                     | Scope                                                                                                                                                                                                                                                                               | Status                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 1. Foundation             | Next.js app, CI, security headers, PWA manifest, Vercel deploys, ADRs                                                                                                                                                                                                               | In review                                               |
| 2. Design                 | Figma design system and screens: v1, then a v2 redesign (search-first discovery, deep filters, closure-based chat)                                                                                                                                                                  | In review ([docs/design.md](design.md))                 |
| 3. Accounts and profiles  | Neon + Drizzle + PostGIS, Better Auth (Google sign-in first), onboarding incl. structured lifestyle/values fields with consent ([ADR 0015](adr/0015-sensitive-profile-data-and-filters.md)), photo uploads (Vercel Blob)                                                            | In progress: database (3a) done, sign-in (3b) in review |
| 4. Discovery and matching | Search-first list + optional swipe mode, mutual filters, dealbreakers/preferences, "why you're seeing" reasons, mutual-like matches, 250 likes/day with rate limiting ([ADR 0012](adr/0012-discovery-without-hidden-ranking.md), [0013](adr/0013-likes-limits-and-monetisation.md)) | Not started                                             |
| 5. Chat and safety        | Realtime chat (Ably), turn-based closure and first-message rules ([ADR 0014](adr/0014-closure-instead-of-ghosting.md)), block/report, moderation queue, push notifications                                                                                                          | Not started                                             |
| 6. Monetisation           | Premium (unlimited likes, see who likes you, saved searches + alerts, travel mode, undo), one price for all, Stripe Checkout (test mode), webhooks, server-side entitlement checks                                                                                                  | Not started                                             |
| 7. Hardening              | Full script CSP, rate limiting, authorization test suite, threat model, load test with seeded data, security review, README write-up                                                                                                                                                | Not started                                             |

## Deferred decisions and known follow-ups

- **Script-level Content-Security-Policy** (Phase 7): waits until all third-party origins are known. Phase 1 ships framing, plugin and `<base>` restrictions only.
- **`Permissions-Policy: payment=()`** must be relaxed in Phase 6 if embedded Stripe payment UI is used.
- **Service worker / offline support and web push** (Phase 5).
- **Email** (password reset, verification) via Resend once email/password sign-in is added.
- **Static analysis (CodeQL)** isn't available for private repos without GitHub Advanced Security. Revisit if the repo goes public.
- **App name and brand**: "Dating App" is a working title, set in `src/config/app.ts`.
