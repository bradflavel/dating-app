# 0008. Realtime chat via Ably

- **Status:** Superseded by [0026](0026-realtime-signals-and-push-notifications.md)
- **Date:** 2026-11-22

## Context

Matched users need realtime chat (instant delivery, typing indicators, read receipts). Vercel's serverless functions can't hold long-lived WebSocket connections ([ADR 0004](0004-nextjs-on-vercel.md)).

## Options considered

1. **Polling.** Simple, but laggy, wasteful and not "realtime".
2. **Self-hosted WebSocket server (e.g. on Fly.io).** Full control, but another service to deploy, scale and secure.
3. **Ably.** Managed pub/sub with presence and message history, token auth issued by the app's server, and a free tier.
4. **Pusher Channels.** Similar to Ably, with smaller free-tier limits.

## Decision

I chose **Ably** for delivery only. Messages are **written to Postgres first** (the source of truth, after authorization checks), then published to a per-match Ably channel. Clients receive Ably tokens scoped to the channels of matches they belong to.

## Consequences

- Blocked or unmatched users lose access immediately, because tokens are scoped to current matches and are short-lived.
- If Ably is unavailable, messages are still stored and appear on the next load, so the app degrades gracefully.
- Adds an external dependency and API key. The free tier is plenty for a portfolio demo.
