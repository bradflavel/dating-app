# 0026. Real-time signals and push notifications

- **Status:** Accepted (supersedes [0008](0008-realtime-ably.md))
- **Date:** 2026-11-25

## Context

Phase 5d makes chat feel live and lets people know about activity when the app is closed. [ADR 0008](0008-realtime-ably.md) proposed Ably, publishing each message to a per-match channel, with tokens scoped to a person's current matches. Building it raised three problems with that design. Message text would pass through a third party. Tokens would have to be reissued whenever a match, block or closure changed someone's channels. And every access rule would need a second copy in Ably's capabilities.

Push notifications add their own questions: what a notification may say on a lock screen, how to stop the server being used to send requests anywhere, and how previews, whose database starts as a copy of production's, stay away from real people's phones.

## Options considered

**Real-time**

1. **Keep polling** (every 5 seconds in a chat). Works, but laggy and wasteful.
2. **ADR 0008's design:** messages published to per-match channels.
3. **A signal, not the message:** one channel per person. The server publishes only "something changed", and the browser fetches the update from the app.

**Push keys**

1. One key pair for every environment. Simple, but a preview, with its copy of production's subscriptions, could notify real people.
2. **Separate key pairs for production and previews.** Push services reject a subscription signed with the other environment's key.

## Decision

- **Ably carries only a refresh signal**, on a per-person channel (`<environment>:user:<id>`). The browser then fetches the change from this app, through the same visibility and match rules as everything else. Ably never sees message text, and a block or closure needs no token changes. A token can only subscribe to its owner's channel (checked in tests), lasts an hour, and comes from `/api/realtime/token` for the signed-in person.
- **Ably's newer packages are used:** `@ably/pubsub-server` on the server and `@ably/pubsub-device` in the browser. New Ably accounts are billed by monthly active users and refuse the classic `ably` package, which I found when the first preview's signals all failed. Server traffic isn't counted as users, and every browser token carries the person's id, as these accounts require.
- **Messages are still written to Postgres first.** Signals and pushes are sent after the response with Next's `after()`, so they never slow down sending, and a failure is only logged.
- **Polling stays as the fallback.** Without `ABLY_API_KEY`, or while disconnected, open screens check every few seconds as before. While connected, they also check once a minute as a safety net.
- **Push notifications** go out for new messages, new matches (to the person who liked first), closed chats and day-3 reminders. They never contain message text ("Maya: Sent you a message"), so nothing private shows on a lock screen. Blocks and unmatches only refresh screens and are never announced.
- **Push endpoints are restricted to the browsers' push services** (Google, Mozilla, Apple and Microsoft hosts), checked when saving and again when sending. A subscription is a URL the browser provides and the server POSTs to, so without this it would be a server-side request forgery hole.
- **Subscriptions are deleted only when the push service says they're gone** (404 or 410). A 403 can mean our own key is wrong, and deleting on it would wipe everyone's subscriptions after a misconfiguration.
- **One device belongs to whoever is signed in.** If someone else signs in on the same browser, its subscription moves to them, so notifications never reach the previous person.
- **Production and previews have separate push keys and channel prefixes**, so a preview can't notify or signal production's people. The keys are made in a moderator's own browser (`/moderation/push-keys`, using built-in cryptography) and pasted into Vercel, so the private key never passes through anything else.
- **Day-3 reminders** are sent by the daily job, once per turn (recorded per chat) and not after "I'm busy". The job moved to `/api/cron/daily`, and runs at 9:17 am Sydney time instead of ADR 0025's 2:17 am, so reminders don't arrive overnight.
- **The service worker caches nothing.** It only shows notifications and opens the right screen, and it must show every push because Safari stops delivering to sites that don't.
- **iPhone needs the Home Screen app** for notifications. The Profile tab explains how; other browsers get an Install button where they support it.

## Consequences

- Live updates cost one extra fetch per change instead of carrying the data, which is a fair price for keeping content and access rules in one place.
- Ably and the push services are optional dependencies. Without them the app works as before, just with polling and no notifications.
- Reminders arrive at 9:17 am Sydney time for everyone. That's fine while users are in Australia and New Zealand; other time zones would need per-person timing.
- Notifications are a short line, never a preview of the message. That's less convenient, but safer on a shared or visible phone.
- There's no per-type notification setting yet (for example, matches but not reminders). It's on the roadmap.
