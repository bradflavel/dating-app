# Dating App (working title)

[![CI](https://github.com/bradflavel/dating-app/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/bradflavel/dating-app/actions/workflows/ci.yml)

A mobile-first dating web app built around search instead of a hidden ranking, chats that close politely instead of going silent, and privacy as a default rather than a setting.

<p>
  <img src="docs/images/discover.webp" alt="Discover: a list of people with shared interests and distance" width="200">
  <img src="docs/images/profile.webp" alt="A profile explaining why you're seeing this person" width="200">
  <img src="docs/images/chat.webp" alt="A chat offering to say you're busy or close politely" width="200">
  <img src="docs/images/filters.webp" alt="Filters: your search, with your preferences above it" width="200">
</p>

**This is a portfolio project about engineering judgement, not hand-typed code.** I built it between 22 November and 13 December 2026 by directing an AI coding agent (Claude Code). I made the product and architecture decisions, tested on my phone, and reviewed and merged every change. The agent wrote most of the code.

## Highlights

- **[41 decision records](docs/adr/README.md)**, one for every significant product, architecture and security choice.
- **562 tests**, 243 of them against a real Postgres + PostGIS database, run by [CI](.github/workflows/ci.yml) on every pull request.
- **[35 reviewed pull requests](https://github.com/bradflavel/dating-app/pulls?q=is%3Apr+is%3Amerged+-author%3Aapp%2Fdependabot)**, each with a description, CI and a preview deployment with its own database branch.
- **[Load test](docs/performance/load-test-2026-11.md)** with 20,000 fake people: Discover's median response with 5 people browsing went from 6 s to 0.18 s, and throughput from 8 to about 110 requests/s.
- **Security work:** a [threat model](docs/security/threat-model.md), a [three-pass security review](docs/security/review-2026-11.md), an [authorization rulebook](docs/security/authorization.md) with tests that fail CI if a page or action forgets to check who's asking, and an enforced [Content Security Policy](docs/adr/0034-content-security-policy.md).

## Demo

<!-- Screen recording goes here. -->

Sign-ups are closed ([ADR 0041](docs/adr/0041-closed-sign-ups.md)), so the deployed app can't be tried without an account. Demo access is available on request.

## What's different about it

- **No hidden score.** Discover is a search you control: list, grid or swipe, sorted however you like, with a plain reason for every person shown ([ADR 0012](docs/adr/0012-discovery-without-hidden-ranking.md)).
- **Preferences and search are separate.** Who you're open to decides who sees you. Your search only changes what you see, so tweaking a slider never makes you disappear. Gender always has to match both ways, so a search can never reach people who aren't open to you ([ADR 0037](docs/adr/0037-preferences-and-search.md)).
- **No ghosting.** Chats show whose turn it is. After a few days you're nudged to reply, say you're busy, or close politely. A week of silence closes the chat and the other person is told ([ADR 0014](docs/adr/0014-closure-instead-of-ghosting.md), [ADR 0025](docs/adr/0025-closing-chats-instead-of-ghosting.md)).
- **Fair to free users.** 250 likes that come back 24 hours after you use each one, every filter free, and messaging always free. Premium is for convenience only: seeing who liked you, undoing a pass, travel mode and saved searches, at one published price ([ADR 0013](docs/adr/0013-likes-limits-and-monetisation.md)).
- **Private by default.**
  - Locations are rounded and shifted by a private offset, and shown only as rough distances.
  - Religion and politics are never used for matching unless you choose to show them.
  - Photos are re-encoded without metadata and served only to people allowed to see them.

  See [ADR 0018](docs/adr/0018-profile-data-location-and-consent.md), [ADR 0019](docs/adr/0019-private-photos-processed-on-the-server.md) and [ADR 0031](docs/adr/0031-privacy-hardening-after-review.md).

- **Safety built in.** Blocking, reporting and moderation. A harasser can't escape a report by unmatching, and a suspended account's chats freeze ([ADR 0024](docs/adr/0024-blocking-reporting-and-moderation.md)).

## How I built it

**I directed and reviewed; the agent wrote the code** ([ADR 0002](docs/adr/0002-ai-assisted-development-workflow.md)). Every feature went through the same loop:

1. A branch and a pull request, with a description I review.
2. CI: formatting, lint, types, all tests against a real Postgres, a check that migrations match the schema, a build, and a dependency audit.
3. A Vercel preview with its own Neon database branch, so I could try it on my phone without touching production. A GitHub Action deletes that database when the PR closes.
4. An ADR for any significant decision, written in my voice.
5. After I merged, a check of production: migrations, health, errors.

**The most valuable part was testing on my phone, not reading code.** Some examples:

- **Security policy.** On a preview, the content security policy's nonces never reached Vercel's partially prerendered pages. Enforced, it would have blocked every page. I chose a policy that works on the platform, ran it report-only, then enforced it once production was clean ([ADR 0034](docs/adr/0034-content-security-policy.md)).
- **Rate limit.** I hit Discover's search limit during normal use. Investigating showed every signed-in page was rendering twice, which doubled database work. The fix halved it ([ADR 0035](docs/adr/0035-load-test-findings.md)).
- **"Likes you".** It said 146 people who liked me weren't shown, with my filters wide open. I decided Premium should show everyone who liked you ([ADR 0036](docs/adr/0036-likes-you-shows-everyone.md)).
- **Preferences and search.** From using dating apps myself, I knew filters change several times a day. That led to splitting preferences from search, and to keeping gender strict to stop a common harassment pattern ([ADR 0037](docs/adr/0037-preferences-and-search.md)).
- **Too much text.** I pushed back on screens with too much explanation. They now use labels and small tooltips.

## Security, privacy and testing

- **[Threat model](docs/security/threat-model.md):** assets, attackers, STRIDE, and the risks I accept for now.
- **[Security review](docs/security/review-2026-11.md):** three independent review passes. Each finding was verified, then fixed with a test or accepted with a reason.
- **[Authorization rulebook](docs/security/authorization.md):** every "who can see or do this?" rule, enforced in one place in the data layer. It has two kinds of test:
  - a behaviour matrix run against a real database, checking each kind of person
  - structural checks that fail CI if a server action, route or page forgets to check who's asking
- **Content Security Policy,** enforced, with violations reported to the moderation page ([ADR 0034](docs/adr/0034-content-security-policy.md)).
- **Postgres-backed rate limits** on every write that matters, and log redaction so query values (answers, locations, messages, tokens) never reach the logs.
- **Account deletion** cancels Stripe first, then deletes photo files, then deletes everything else. Retention limits cover what's kept ([ADR 0032](docs/adr/0032-account-deletion-and-data-retention.md)).
- **Stripe runs in test mode only:** a live key is refused.

## Performance

A load test with 20,000 realistic fake people ([report](docs/performance/load-test-2026-11.md)) found three problems:

- JIT compilation added 1.5 s to every Discover query.
- Distance checks scanned everyone.
- Every page rendered twice.

After the fixes, on the same machine:

| Measure                                  | Before       | After                |
| ---------------------------------------- | ------------ | -------------------- |
| Discover with 5 people browsing (median) | 6 s          | 0.18 s               |
| Throughput                               | 8 requests/s | about 110 requests/s |

Testers can add the same crowd to a preview to try the app at that size.

## Stack

| Concern    | Choice                                                                               |
| ---------- | ------------------------------------------------------------------------------------ |
| App        | Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS, installable PWA |
| Hosting    | Vercel, with a preview per pull request                                              |
| Database   | Neon Postgres + PostGIS, Drizzle ORM, with a database branch per preview             |
| Auth       | Better Auth with Google sign-in, closed to an allowlist                              |
| Photos     | Vercel Blob (private), processed on the server with sharp                            |
| Real time  | Ably (signals only, never message content) and web push                              |
| Maps       | Leaflet with MapTiler map images and place search (travel mode)                      |
| Payments   | Stripe Checkout and billing portal (test mode)                                       |
| Tests / CI | Vitest, GitHub Actions, Dependabot                                                   |

## Documentation

- [Decision records](docs/adr/README.md): why things are the way they are
- [Roadmap](docs/roadmap.md): phases, what's done, known follow-ups
- [Design](docs/design.md): the Figma design system and screens
- [Security](docs/security/) and [performance](docs/performance/) write-ups

## Running it locally

You need Node 26 (see `.nvmrc`), a Postgres database with PostGIS, and a Google OAuth client for sign-in.

```bash
npm ci
```

```bash
cp .env.example .env.local
```

Fill in `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `BETTER_AUTH_SECRET` and the Google client. Add your Google email to `SIGNUP_ALLOWED_EMAILS`, or sign-in will refuse to create your account. Set `PHOTO_STORAGE_DIR` to keep photos in a local folder.

```bash
npm run db:migrate
```

```bash
npm run dev
```

**Checks** (CI runs the same; database tests run when `TEST_DATABASE_URL` points at a Postgres + PostGIS database it may create databases in):

```bash
npm run format:check && npm run lint && npm run typecheck && npm test && npm run build
```

**Load test:** see [the report](docs/performance/load-test-2026-11.md#re-running-it). It runs against a local database only.

## Status

**Phases 1–7 are done:**

- accounts, onboarding and private photos
- search-first Discover, filters, likes and matches
- chat with polite closing, safety and moderation
- real-time updates and push notifications
- Premium
- hardening: security review, account deletion, authorization tests, CSP, load test

**Phase 8, polish, is in progress:** a bio, more gender options, a welcome screen with draft Terms and Privacy, travel mode with a map, chat tools and contact sharing are done. Magic-link sign-in hasn't started.

The app is deployed, but sign-ups are closed: only emails on an allowlist can create an account, and existing accounts sign in as normal ([ADR 0041](docs/adr/0041-closed-sign-ups.md)). Before opening sign-ups, I'd add:

- preview databases that don't copy production data
- bot protection on sign-up
- longer log retention
- an appeal route for suspensions
- reviewed Terms and Privacy pages, with a contact address (drafts are in the app)

All of these are listed in the [threat model](docs/security/threat-model.md#residual-risks-i-accept-for-now) and the [roadmap](docs/roadmap.md).

## Licence

[MIT](LICENSE)
