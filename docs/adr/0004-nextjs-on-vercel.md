# 0004. Next.js (App Router) on Vercel

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

I need a full-stack TypeScript framework (UI plus server logic) and hosting that gives preview deployments per branch, all operable from a cloud development environment.

## Options considered

1. **Next.js on Vercel.** Server Components and Server Actions keep data access on the server by default. Vercel gives zero-config deploys, previews per PR and a marketplace for databases and storage. Risk: Vercel lock-in for some features and costs at scale.
2. **Remix / React Router v7 on Fly.io or Railway.** Good web fundamentals and more portable hosting, but more deployment plumbing for me to manage.
3. **Separate SPA + API (e.g. Vite + Express/Fastify).** Clear separation, but two deployables and more boilerplate for a solo portfolio project.

## Decision

I chose Next.js 16 (App Router, TypeScript strict, Tailwind CSS) deployed on Vercel, linked to the GitHub repo so every branch deploys automatically.

## Consequences

- Server-first rendering means database credentials and authorization logic never ship to the browser.
- Serverless functions can't hold long-lived WebSocket connections, so realtime chat needs a managed service ([ADR 0008](0008-realtime-ably.md)).
- To limit lock-in I avoid Vercel-only APIs where a portable equivalent exists. The database is plain Postgres ([ADR 0005](0005-neon-postgres-over-supabase.md)), and Next.js can be self-hosted if needed.
- Next.js 16 differs from older versions, and from what AI models were trained on. The agent's instructions require it to consult the version-matched docs bundled in `node_modules/next/dist/docs/` (see `AGENTS.md`).
