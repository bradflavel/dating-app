# Dating App (working title)

A mobile-first dating web app built around search rather than a hidden ranking: mutual filters, list, grid or swipe views, matching, real-time chat that closes politely instead of going silent, safety tools, push notifications, and a fair freemium model.

**This is a portfolio project about engineering judgement, not hand-typed code.** I built it by directing an AI coding agent (Claude Code) in the cloud: I make the product and architecture decisions, review every change, and own the result. The agent writes most of the code. What it demonstrates:

- **Design decisions and tradeoffs**, written down as [Architecture Decision Records](docs/adr/README.md)
- **Responsible AI-assisted delivery**: feature branches, reviewed pull requests, CI gates and preview deployments ([ADR 0002](docs/adr/0002-ai-assisted-development-workflow.md))
- **Security built in from the first commit** ([ADR 0010](docs/adr/0010-security-baseline.md))
- **A fair, credible monetisation model**: generous free use, every filter free, and Premium for convenience only ([ADR 0013](docs/adr/0013-likes-limits-and-monetisation.md))

## Stack

| Concern    | Choice                                                             |
| ---------- | ------------------------------------------------------------------ |
| App        | Next.js 16 (App Router), TypeScript, Tailwind CSS, installable PWA |
| Hosting    | Vercel (preview deployment per PR)                                 |
| Database   | Neon serverless Postgres + PostGIS, Drizzle ORM                    |
| Auth       | Better Auth                                                        |
| Photos     | Vercel Blob                                                        |
| Realtime   | Ably (signals only) and web push notifications                     |
| Payments   | Stripe (test mode)                                                 |
| Tests / CI | Vitest, GitHub Actions, Dependabot                                 |

## Status

See the [roadmap](docs/roadmap.md). **Phases 1 to 6 are done**: accounts and onboarding, private photos, search-first Discover with mutual filters and list, grid and swipe views, likes and matches, messaging, block, unmatch, report and moderation, closing chats instead of ghosting, real-time updates and push notifications, and Premium (Stripe test mode). **Currently: Phase 7, hardening**, followed by the full write-up.

Design system and screens: [docs/design.md](docs/design.md). Every significant decision: [docs/adr](docs/adr/README.md).

## Development

Requires Node 26 (see `.nvmrc`). Database tests need a Postgres + PostGIS database in `TEST_DATABASE_URL`; see `.env.example`.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests
npm run lint && npm run typecheck && npm run build
```
