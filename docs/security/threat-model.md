# Threat model

- **Last reviewed:** 2026-12-13 (before making the repository public)
- **Scope:** the deployed web app (Next.js on Vercel), its database (Neon Postgres + PostGIS), photo storage (Vercel Blob), and the services it calls (Google sign-in, Stripe, Ably, web push services).

A dating app holds some of the most sensitive data people share online: who they are attracted to, where they live, what they look like, private messages and, optionally, religion and politics. Being outed, located or harassed is a realistic harm, not a theoretical one. This document lists what I'm protecting, from whom, how, and what risk remains. Each defence links to the decision record behind it.

## What's worth protecting

| Asset                                  | Why it matters                                                 | Where it lives                                                                                                                                     |
| -------------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Location                               | Finding where someone lives enables stalking                   | `profiles.location`, rounded to ~1 km ([ADR 0018](../adr/0018-profile-data-location-and-consent.md))                                               |
| Photos                                 | Identity; sharing outside the app; scraping                    | Vercel Blob, served only through an access-checked route ([ADR 0019](../adr/0019-private-photos-processed-on-the-server.md))                       |
| Orientation and gender                 | Being outed can be dangerous                                   | `profiles.gender`, `interested_in`, and `gender_details` (shown only when added, never matched: [ADR 0038](../adr/0038-gender-options.md))         |
| Sensitive answers (religion, politics) | Special-category data; consent-based                           | `profiles`, shown only if the person chooses ([ADR 0015](../adr/0015-sensitive-profile-data-and-filters.md))                                       |
| Messages                               | Private conversations; evidence in reports                     | `messages`, `report_messages` ([ADR 0023](../adr/0023-messaging-between-matches.md), [ADR 0024](../adr/0024-blocking-reporting-and-moderation.md)) |
| Contact details                        | Lets someone reach a person outside the app, past blocking     | `contact_details`, shared cards in `messages` ([ADR 0040](../adr/0040-contact-sharing.md))                                                         |
| Who likes whom, blocks, reports        | Social harm if revealed (a block or report is never announced) | `likes`, `passes`, `blocks`, `reports`                                                                                                             |
| Accounts and sessions                  | Taking over someone's account exposes all of the above         | Better Auth tables, Google sign-in ([ADR 0017](../adr/0017-self-hosted-better-auth-over-neon-managed.md))                                          |
| Premium status and payments            | Getting paid features free; charging people wrongly            | `premium_subscriptions`, Stripe ([ADR 0028](../adr/0028-premium-payments-and-entitlements.md))                                                     |
| Secrets                                | Database URL, auth secret, Stripe, Ably and push keys          | Vercel environment variables only ([ADR 0010](../adr/0010-security-baseline.md))                                                                   |

## Who might attack it

1. **A curious or obsessive user**, signed in normally, trying to see people they shouldn't, find where someone lives, or learn who blocked them.
2. **A harasser** who has been blocked or unmatched and wants to keep contact or escape a report.
3. **A scraper or bot** creating accounts to collect photos and profiles, or mass-liking.
4. **Someone without an account**, probing routes, the webhook and the daily job.
5. **Someone abusing payments**, trying to get Premium without paying.
6. **A compromised dependency or third party** (npm package, push service, Stripe or Ably outage).
7. **Insider error**: me or the AI agent making a mistake, a preview touching production, a secret committed by accident.

## Trust boundaries

```
Browser (untrusted) ──► Vercel edge: proxy.ts (convenience only, not a security check)
        │
        ▼
Server actions / route handlers ── requireUser() ── data layer (all rules live here)
        │                                                │
        │                                                ▼
        │                                     Neon Postgres (+ preview branches)
        ├──► Vercel Blob (photos, private; previews write under previews/)
        ├──► Stripe API  ◄── Stripe webhook (signed)
        ├──► Ably (signals only, never content)
        └──► Push services (FCM, Apple, Mozilla, Microsoft; endpoint allowlist)
Vercel Cron ──► /api/cron/daily (bearer secret)
```

Everything from the browser is untrusted: form data, action arguments, ids in URLs, headers and uploaded files. The only identity the server trusts is the session it looks up itself.

## Threats and defences (STRIDE)

### Spoofing (pretending to be someone else)

- **Session theft or forgery:** sessions are signed, HTTP-only, secure cookies managed by Better Auth. Sign-in is through Google only, so there are no passwords to steal. Suspended accounts can't start a session ([ADR 0024](../adr/0024-blocking-reporting-and-moderation.md)).
- **Strangers creating accounts:** sign-ups are closed. A new account is only created for an email in `SIGNUP_ALLOWED_EMAILS`, checked in one Better Auth hook where every user is created. With the list empty, nobody new gets in. Existing accounts sign in as normal ([ADR 0041](../adr/0041-closed-sign-ups.md)).
- **"Act as another user":** every server action takes the user from the session (`requireUser`), never from its arguments.
- **Fake Stripe events:** the webhook verifies Stripe's signature before reading anything. Even a genuine event is only a prompt: the app fetches the subscription from Stripe itself ([ADR 0028](../adr/0028-premium-payments-and-entitlements.md)).
- **Fake daily-job calls:** `/api/cron/daily` requires `CRON_SECRET`, compared in constant time.

### Tampering (changing data you shouldn't)

- **Changing other people's data:** every write is scoped to the session user in the data layer, under row locks where a race matters (likes, matches, messages, closures, Premium syncs).
- **Cross-site scripting:** React escapes everything it renders, and no user content goes through `dangerouslySetInnerHTML`. Behind that, a Content Security Policy stops pages loading scripts from, or sending data to, any host but this site and Ably. It's enforced, after a report-only period with no violations, and anything it blocks is still reported ([ADR 0034](../adr/0034-content-security-policy.md)).
- **SQL injection:** all queries are built with Drizzle's parameterised `sql` templates. There is no string concatenation into SQL.
- **Bios:** plain text, shown with React's escaping and never as links. Invisible characters (such as right-to-left overrides) are removed, blank lines are limited, and the database caps the length at 500 characters.
- **Uploads:** photos are decoded and re-encoded on the server, with size and pixel limits, which strips all metadata (including GPS) ([ADR 0019](../adr/0019-private-photos-processed-on-the-server.md)).
- **Premium from the browser:** impossible by design. Premium comes only from Stripe's own record, tagged with the owner and environment.

### Repudiation (denying what happened)

- Reports keep their own copy of the profile (including the bio) and the last 200 messages, so evidence survives deletion by either person ([ADR 0024](../adr/0024-blocking-reporting-and-moderation.md)).
- Stripe events are recorded by id. Consent to sensitive fields is logged with the policy version.
- Each daily job run is recorded (counts only) and shown to moderators ([ADR 0032](../adr/0032-account-deletion-and-data-retention.md)).
- **Gap:** there's no general audit log of moderator actions. That's acceptable with one moderator, and needed if there are ever more.

### Information disclosure (seeing what you shouldn't)

- **One visibility rule:** you find people within your search. Gender always works both ways, and by default their age and distance preferences must fit you too. Nobody is found across a block or a suspension. Matches keep seeing each other. Discover, profiles, photos, likes and chat all use the same SQL rule, `inSearch` / `canSee` in `src/discovery/data.ts` ([ADR 0020](../adr/0020-discover-mutual-visibility-and-demo-profiles.md), [ADR 0037](../adr/0037-preferences-and-search.md)).
- **Unwanted attention by gender:** nobody can be shown to people of a gender they aren't open to, whatever a search or checkbox says, so, for example, men can't search for women who only date women ([ADR 0037](../adr/0037-preferences-and-search.md)).
- **Location:**
  - shifted by a fixed private 400–1,000 m per person, then rounded to about 1 km, so faked positions can only ever measure a point up to a kilometre from home ([ADR 0031](../adr/0031-privacy-hardening-after-review.md))
  - can change at most 30 times a day, with the travel pin counted separately ([ADR 0039](../adr/0039-travel-map.md))
  - shown only as coarse distance labels, sorted by label
  - a travel pin is snapped to a ~5 km grid before it's stored, and named after the town there, not the exact spot ([ADR 0039](../adr/0039-travel-map.md))
- **Photos:** never public URLs. Each request is checked against the visibility rule.
- **Sensitive answers:** shown only with consent, and never used for matching unless shown. Filtering on them requires showing your own, so a filter can't reveal a hidden answer ([ADR 0021](../adr/0021-deeper-filters-and-dealbreakers.md), [ADR 0031](../adr/0031-privacy-hardening-after-review.md)).
- **"Likes you":** the free count doesn't follow your own filters, so changing them can't reveal who liked you. Premium lists everyone who liked you, and only Premium can open their profiles, so a free user can't test whether someone liked them ([ADR 0036](../adr/0036-likes-you-shows-everyone.md)).
- **Notifications:** never include message text or the name of anyone in an alert ([ADR 0026](../adr/0026-realtime-signals-and-push-notifications.md)).
- **Real-time:** Ably only carries "something changed". Each browser's token can only subscribe to its own channel.
- **Previews:** they have their own database branch and photo prefix, and their own push and real-time keys. A preview can't notify, charge or change production ([ADR 0016](../adr/0016-database-access-and-migrations.md), [ADR 0019](../adr/0019-private-photos-processed-on-the-server.md), [ADR 0028](../adr/0028-premium-payments-and-entitlements.md)).
- **Errors and logs:** errors shown to users are generic. Environment validation names variables, never their values. Database errors are redacted before logging, so query values (answers, locations, messages) never reach the logs.

- **Deleting your account** removes your data straight away. It cancels Premium in Stripe first, deletes your photo files, and keeps only reports (for a year after they're resolved) and suspensions ([ADR 0032](../adr/0032-account-deletion-and-data-retention.md)). Photo files nobody points to are cleaned up daily.

### Denial of service and abuse

- **Postgres-backed rate limits** on searches, profile views, likes and passes (60 a minute), filter changes, messages, reports, blocks, photo uploads and changes, profile edits, location and travel changes (30 a day each, [ADR 0039](../adr/0039-travel-map.md)), place searches, payments and the Stripe return, Premium settings, push devices and demo tools ([ADR 0020](../adr/0020-discover-mutual-visibility-and-demo-profiles.md), [ADR 0022](../adr/0022-likes-passes-and-matches.md), [review](review-2026-11.md)).
- **Uploads** are capped at 25 megapixels and processed one size at a time. Each person can have at most 10 push devices.
- **Daily like limit** and a 20-chat cap ([ADR 0013](../adr/0013-likes-limits-and-monetisation.md), [ADR 0025](../adr/0025-closing-chats-instead-of-ghosting.md)).
- **Size caps:** on webhook bodies, uploads and every text field.
- **New accounts:** sign-ups are closed to everyone but an allowlist, so nobody else can flood the app with accounts ([ADR 0041](../adr/0041-closed-sign-ups.md)). If sign-ups ever open, they'll need bot protection (for example, Vercel BotID) first.

### Elevation of privilege

- Every authorization rule is listed in the [rulebook](authorization.md) and tested against every kind of person. Structural tests fail CI if a server action, route or page doesn't check who's asking ([ADR 0033](../adr/0033-authorization-test-suite.md)).

- Moderator and demo-tester rights, and who may sign up, come from server-side email lists (`MODERATOR_EMAILS`, `DEMO_TESTER_EMAILS`, `SIGNUP_ALLOWED_EMAILS`), checked in both the pages and the actions. Moderators can see a reported person's photos only while a report is open or recently resolved, and a suspension acts on the person named in the report, never an id sent by the form.
- Suspended people's chats are frozen: no reminders, closures or notifications name the people they talked to.
- Premium is checked in the data layer next to each feature's other rules, not in the UI.
- Saved contact details are only read for their owner. A shared card carries the sender's saved value, read on the server, and only after each person has sent 3 messages; its link is built from that checked value ([ADR 0040](../adr/0040-contact-sharing.md)).
- **Supply chain** ([ADR 0010](../adr/0010-security-baseline.md)):
  - lockfile and `npm ci`
  - Actions pinned to commit SHAs
  - CI has read-only permissions
  - Dependabot
  - `npm audit` in CI
  - only Stripe test-mode keys are accepted

## Residual risks I accept for now

| Risk                                                                                                        | Why it's accepted                                                                                             | When it must be fixed            |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Previews start with a copy of production data                                                               | Only a few people I know have accounts, and previews need a Vercel login to open                              | Before sign-ups open             |
| The CSP allows inline scripts, so an injected one would run (but couldn't load code or send data elsewhere) | Nonces don't reach partially prerendered pages on Vercel ([ADR 0034](../adr/0034-content-security-policy.md)) | If Next.js and Vercel support it |
| No bot protection on sign-up                                                                                | Sign-ups are closed to an allowlist ([ADR 0041](../adr/0041-closed-sign-ups.md))                              | Before sign-ups open             |
| Logs kept for 1 hour (Vercel Hobby)                                                                         | Limits investigation after the fact                                                                           | Before launch (log drain)        |

## Security review, November 2026

See [review-2026-11.md](review-2026-11.md) for the findings of the Phase 7a review and how each was resolved.
