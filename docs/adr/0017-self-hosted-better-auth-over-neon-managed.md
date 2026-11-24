# 0017. Keep Better Auth self-hosted rather than Neon's managed Better Auth

- **Status:** Accepted
- **Date:** 2026-11-24

## Context

[ADR 0006](0006-authentication-better-auth.md) chose Better Auth, configured inside the app. Since then, Neon has launched **Managed Better Auth** ("Neon Auth"). Neon runs the Better Auth server, while users and sessions live in a `neon_auth` schema in my own database, and each database branch gets its own isolated auth data. Before building sign-in, I evaluated whether to switch.

I couldn't open neon.com directly from my cloud development environment, so this evaluation relies on Neon's docs and FAQ as quoted in search results (sources below).

## Options considered

1. **Neon Managed Better Auth.**
   - Pros: less code to own, security patches handled by Neon, users still in my database, auth that branches with the database, and free for up to 60,000 monthly active users per Neon's FAQ.
   - Cons: no custom Better Auth plugins or hooks (webhooks instead), a Neon-specific SDK and cookies, and the `neon_auth` schema only exists on Neon.
2. **Self-hosted Better Auth** (ADR 0006).
   - Pros: full plugin and hook control, runs anywhere Postgres runs, and no additional vendor dependency.
   - Cons: I own its configuration, migrations, rate-limit storage and upgrades.

## Decision

I'm staying with **self-hosted Better Auth**. In order of weight:

1. **Testing.** My database strategy ([ADR 0016](0016-database-access-and-migrations.md)) tests real code against real Postgres in CI, and keeps production credentials only in Vercel. Managed auth can't run on a plain Postgres. Either sign-in would go untested in CI, or Neon credentials would have to go into GitHub.
2. **Control for safety features.** Moderation (banning reported users), account deletion including sensitive data ([ADR 0015](0015-sensitive-profile-data-and-filters.md)) and rate-limit tuning all benefit from Better Auth's plugins and hooks, which the managed version doesn't allow.
3. **Its standout feature doesn't apply yet.** Auth that branches with the database only helps once preview deployments get their own database branch, and they currently don't (ADR 0016).

It was a close call. Without the real-database testing requirement, managed would have been the better trade.

## How it's configured

- **Google sign-in first** (ADR 0006), with Google's account chooser always shown (`prompt=select_account`), so shared devices don't sign in silently.
- **Previews:** Google needs every redirect URL registered in advance, and each preview has a new URL. Better Auth's `oAuthProxy` plugin routes the Google callback through production and back to the preview. URLs are resolved per environment from Vercel's system variables (`src/auth/urls.ts`, unit tested).
- **Rate limiting** is stored in Postgres, because serverless instances don't share memory: 100 requests per minute per IP overall, and 10 per minute for starting a sign-in. The client IP comes from `x-vercel-forwarded-for`, which clients can't spoof on Vercel.
- **Google tokens** are encrypted at rest (`encryptOAuthTokens`). The app doesn't use them after sign-in.
- **Origin checks are explicitly on.** Better Auth silently disables its origin and redirect-URL checks when it detects a test run. I set `disableOriginCheck: false`, so tests exercise the same protections as production. A test showed the CSRF and open-redirect tests fail without it.
- **Sessions** are checked on the server in every page and action (`src/auth/session.ts`). `proxy.ts` only does a fast cookie-presence redirect and isn't the security boundary.

## Consequences

- Sign-in is covered by integration tests against real Postgres: Google redirect parameters (state and PKCE), CSRF, open redirects, rate limiting, tampered cookies, and session removal when a user is deleted.
- I'm responsible for keeping Better Auth updated (Dependabot covers this) and for its migrations, generated into `drizzle/` like any other schema change.
- If preview branching starts working and the managed service gains plugin support, I can revisit this. The data is Better Auth's standard schema either way.

## Sources

- [Should I use Managed Better Auth or self-host Better Auth? (Neon FAQ)](https://neon.com/faqs/managed-better-auth-vs-self-hosting-better-auth)
- [Managed Better Auth overview (Neon Docs)](https://neon.com/docs/auth/overview)
- [Which auth service is free for up to 60,000 monthly active users? (Neon FAQ)](https://neon.com/faqs/free-auth-service-60000-monthly-active-users)
- [Getting started with Managed Better Auth and Next.js (Neon Guides)](https://neon.com/guides/neon-auth-nextjs)
