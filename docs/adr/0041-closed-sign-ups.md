# 0041. Closed sign-ups with an email allowlist

- **Status:** Accepted
- **Date:** 2026-12-13

## Context

The repository is now public and the app is deployed at a public URL. Until now, anyone with a Google account could sign in and get an account. That was fine while nobody knew the app existed, but a public repository makes the URL easy to find.

I don't want strangers creating accounts. This is a portfolio project, not a live service: there's no moderation rota, the Terms and Privacy pages are still drafts, and the threat model already lists "no bot protection on sign-up" and "no protection against floods of new accounts" as gaps. I still want to let in a few people I choose, and anyone who already has an account should keep working as before.

## Options considered

1. **Leave sign-ups open.** Nothing to build, but every gap above stays open to anyone who finds the URL.
2. **Hide the sign-in button.** Hiding UI isn't a control. The sign-in endpoint would still create accounts.
3. **Restrict the Google OAuth client to test users in Google Cloud.** Works, but the rule lives outside the code, isn't tested, and Google's test mode has its own limits and warning screens.
4. **Refuse new accounts on the server unless the email is on a list kept in an environment variable.** One rule, enforced where accounts are created, and covered by tests. Changing the list is a Vercel setting and a redeploy, not a code change.

## Decision

I chose option 4.

- **One check, where accounts are created.** A Better Auth `user.create.before` database hook in `src/auth/server.ts`, next to the suspension check, refuses to create a user unless their email is in `SIGNUP_ALLOWED_EMAILS`. The hook runs for every new account, whichever way it's made, so there's no second path to close.
- **The list.** `SIGNUP_ALLOWED_EMAILS` is comma-separated and matched ignoring case and surrounding spaces, like `DEMO_TESTER_EMAILS` (ADR 0020). If it's unset or empty, nobody new can sign up. That's the safe default: forgetting to set it closes sign-ups rather than opening them.
- **Existing accounts are unaffected.** Signing in as someone who already has an account doesn't create a user, so the hook never runs. Taking an email off the list doesn't lock that person out. Suspension (ADR 0024) and account deletion (ADR 0032) are the tools for that.
- **A clear message.** The refusal carries the code `SIGNUPS_CLOSED`. Better Auth sends the person back to the welcome page with that code, which shows "Sign-ups aren't open yet, so only existing accounts can sign in. If you have one, use the same Google account." No account, session or Google token is stored for them.
- **Demo profiles and the load-test crowd** are written straight to the database by their own code, not through Better Auth, so they don't need to be on the list.

## Consequences

- The sign-up gaps in the threat model are closed for now: a stranger can't create an account, so they can't reach Discover, chat or uploads.
- Letting someone in means adding their email in Vercel (Production, and Preview if they test previews) and redeploying. Their first sign-in then creates the account as normal.
- Anyone I share the demo with needs to be added first, or use an existing account. The README says demo access is available on request for this reason.
- If the app ever opens to the public, this becomes the place to add real sign-up protection (bot checks, rate limits on account creation) instead of an allowlist. That would be a new ADR superseding this one.
