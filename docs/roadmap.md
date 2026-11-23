# Roadmap

Each phase is delivered as one or more pull requests from `feat/*` branches, each with a Vercel preview deployment.

| Phase                     | Scope                                                                                                                                    | Status                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1. Foundation             | Next.js app, CI, security headers, PWA manifest, Vercel deploys, ADRs                                                                    | In review                                                                      |
| 2. Design                 | Figma design system and key screens: onboarding, profile, discover, matches, chat, paywall                                               | In progress: design system done, 2 of 12 screens ([docs/design.md](design.md)) |
| 3. Accounts and profiles  | Neon + Drizzle + PostGIS, Better Auth (Google sign-in first), onboarding, photo uploads (Vercel Blob), preferences                       | Not started                                                                    |
| 4. Discovery and matching | Swipe deck, mutual-like matches, daily curated picks, search filters (distance, age, gender, orientation, intentions, height, interests) | Not started                                                                    |
| 5. Chat and safety        | Realtime chat (Ably), block/report, moderation queue, push notifications                                                                 | Not started                                                                    |
| 6. Monetisation           | Free vs premium tiers, Stripe Checkout (test mode), webhooks, server-side entitlement checks                                             | Not started                                                                    |
| 7. Hardening              | Full script CSP, rate limiting, authorization test suite, threat model, load test with seeded data, security review, README write-up     | Not started                                                                    |

## Deferred decisions and known follow-ups

- **Script-level Content-Security-Policy** (Phase 7): waits until all third-party origins are known. Phase 1 ships framing, plugin and `<base>` restrictions only.
- **`Permissions-Policy: payment=()`** must be relaxed in Phase 6 if embedded Stripe payment UI is used.
- **Service worker / offline support and web push** (Phase 5).
- **Email** (password reset, verification) via Resend once email/password sign-in is added.
- **Static analysis (CodeQL)** isn't available for private repos without GitHub Advanced Security. Revisit if the repo goes public.
- **App name and brand**: "Dating App" is a working title, set in `src/config/app.ts`.
