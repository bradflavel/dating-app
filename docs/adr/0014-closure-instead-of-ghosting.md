# 0014. Closure instead of ghosting, and better first messages

- **Status:** Accepted
- **Date:** 2026-11-23

## Context

Ghosting (going silent on someone without explanation) is one of the most common complaints about dating apps. Outside genuinely unsafe situations, I think it's poor behaviour, and the apps make it effortless. A related problem is the low-effort, copy-pasted opener ("hey") sent to dozens of people.

I want the product to make the respectful option the easy option, without punishing people who are simply busy.

## Options considered

**Ghosting**

1. **Do nothing.** The industry norm.
2. **A low cap on concurrent conversations** (e.g. 5). Forces focus, but feels restrictive and doesn't stop silent abandonment.
3. **Delete messages if they aren't answered in time.** Creates pressure, and destroys evidence needed for safety reports.
4. **Turn-based closure:** track whose turn it is, nudge, then close the conversation with a notification so nobody is left in silence. Combine with a high conversation cap.

**First messages**

1. Minimum length only. Stops "hey", but is easy to pad.
2. Exact-duplicate blocking. Easy to dodge by changing one word.
3. **Minimum length, plus near-duplicate detection, plus profile-based reply suggestions.**
4. Requiring every opener to reference a profile item. Strongest, but restrictive.

## Decision

**Closure**

- Each conversation shows **whose turn it is**.
- On your turn: a gentle reminder at **day 3**, and the conversation **closes at day 7** if you haven't replied.
- One **"I'm busy this week"** extension per conversation.
- **Close politely** is available at any time. It sends a kind closing message.
- **The other person is always notified** when a conversation closes, whether manually or automatically. Closure replaces silence.
- When a conversation closes, the person disappears from your chat list and can't be messaged. **Messages are retained server-side** so reports still work.
- A **high cap of 20 active conversations.** To start another, you close one, which always notifies the other person.
- **Block and report bypass all of this,** for situations where ending contact without notice is the safe choice.
- Only positive signals are ever shown publicly (e.g. "Usually replies within a day"). There's no public penalty.

**First messages**

- **Minimum 20 characters.**
- **Near-duplicate detection:** before a first message is sent, the server compares it with that user's recent openers using Postgres trigram similarity (`pg_trgm`, supported on Neon). If it's too similar, the user is asked to personalise it.
- **Reply suggestions** in the composer point to items on the other person's profile (interests, prompts, date ideas). They're optional, never required.

All timings, the cap and the similarity threshold are configuration values.

## Consequences

- Conversations become a small state machine (active → reminded → closing → closed, plus extended), driven by a scheduled job. That's a good, testable piece of backend logic, but it needs care with time zones and idempotent processing.
- Closure messages need careful, kind default wording, reviewed for tone.
- Near-duplicate checks add a query on send. It's cheap with a trigram index, but needs a sensible threshold to avoid false positives. I'll tune it with test data.
- Some users may find the timer pressuring. The busy extension, the 7-day window and the positive-only signals are there to soften it, and the numbers can change.
