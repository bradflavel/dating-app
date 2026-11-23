# 0006. Authentication with Better Auth

- **Status:** Accepted (implemented in Phase 3)
- **Date:** 2026-11-22

## Context

Without Supabase ([ADR 0005](0005-neon-postgres-over-supabase.md)) the app needs its own authentication: sign-up, sign-in, sessions, social login and later email verification. Dating apps hold sensitive personal data, so auth must be robust, and rolling my own crypto or session handling is not acceptable.

## Options considered

1. **Hand-rolled auth.** Full control, but high risk and no portfolio value. Ruled out.
2. **Clerk / Auth0 (hosted).** Polished, with hosted UI, MFA and bot protection. Costs grow per monthly active user, user data lives with a third party, and lock-in is high.
3. **Auth.js (NextAuth).** Popular, but email/password support is deliberately limited and the v5 transition has been slow.
4. **Better Auth.** Open-source TypeScript library. Stores users and sessions in the app's own Postgres via a Drizzle adapter, supports email/password and OAuth, and has plugins for rate limiting, 2FA and admin roles.

## Decision

I chose **Better Auth** with the Drizzle adapter against the app's Neon database. I'm starting with **Google sign-in** (no email infrastructure needed and it reduces fake accounts), and adding email/password with verification via **Resend** later.

## Consequences

- User and session data stays in the app's database, with no per-user fees and no vendor lock-in.
- I'm responsible for configuring it correctly: secure cookies, CSRF protection, rate limits on auth endpoints and session expiry. These are covered by tests and the Phase 7 security review.
- Requires a Google OAuth client (which I create in Google Cloud Console) and an auth secret stored in Vercel environment variables.
