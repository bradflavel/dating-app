# 0023. Messaging between matches

- **Status:** Accepted
- **Date:** 2026-11-25

## Context

Phase 5a adds messaging. [ADR 0014](0014-closure-instead-of-ghosting.md) already set the first-message rules: at least 20 characters, near-copies of your own openers blocked with `pg_trgm`, and suggestions from the other person's profile. It also said messages are kept on the server, so reports work. [ADR 0008](0008-realtime-ably.md) proposed Ably for real-time delivery. This ADR covers how messages are stored and delivered in the first version, and what's left for 5b to 5d.

## Options considered

**Storage:** messages attached to the match (simple, but ending a match would delete them, losing evidence a report needs), or **messages stored per pair of people**, independent of the match.

**Delivery:** real-time from day one with Ably (needs an account, a key and token auth, before the basics are proven), or **the page checking for new messages every few seconds**, with Ably added in 5d.

**Where the "first message" rules run:** in the browser only (easy to bypass), or **on the server, inside the transaction that saves the message**.

## Decision

- **Messages are stored per pair** (`user_a < user_b`, the same ordering as matches), with the sender, body, time and when it was read. Database constraints check the pair order, that the sender is one of the two, and a 1 to 2000 character body. Ending a match (5b) won't delete them. Deleting an account does for now; 5b's reports will keep their own copy of reported messages, so evidence survives.
- **Only matched people can message or read a conversation.** To anyone else the chat page doesn't exist.
- **Opener rules run on the server** in the transaction that saves the message, under a lock on both people, so "is this the first message?" can't race:
  - **At least 20 characters,** counted after collapsing whitespace, so padding doesn't count.
  - **Not too similar to one of your own last 50 openers** (`pg_trgm` similarity of 0.6 or more). Only your own openers count, never other people's.
  - **Suggestions** come from the other person's interests, shared ones first. They're starting points that fill the message box to be edited, never sent automatically.
  - The thresholds are configuration values.
- **Text only, shown as plain text.** React escapes it, nothing is turned into HTML or links, and a test checks markup round-trips untouched.
- **Rate limit:** 20 messages a minute per person.
- **Delivery for now:** an open chat checks for new messages every 5 seconds, and the Chats list every 10, only while the tab is visible. Real-time delivery (Ably, ADR 0008) and push notifications come in Phase 5d, and will replace polling without changing storage.
- **Matches became the Chats tab** (as in the Figma v2 design), with new matches in a row at the top and conversations below. `/matches` redirects there.
- **Demo profiles reply** with a canned line, so chat can be tried on production.

## Consequences

- Polling costs a request every few seconds per open chat. That's fine at this scale and simple to reason about; 5d removes it.
- Whose turn it is, reminders, closing politely and the 20-chat cap (ADR 0014) build on these tables in Phase 5c. Block, unmatch and report come in 5b.
- No images, voice or read receipts shown to the other person yet. "Read" is stored only to show unread counts to the recipient.
