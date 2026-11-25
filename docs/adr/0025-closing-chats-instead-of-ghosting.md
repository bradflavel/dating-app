# 0025. Closing chats instead of ghosting: how it works

- **Status:** Accepted
- **Date:** 2026-11-25

## Context

[ADR 0014](0014-closure-instead-of-ghosting.md) decided what closure should be: whose turn it is, a reminder at day 3, closing at day 7, one "I'm busy" extension, polite closing, the other person always told, and a cap of 20 chats. Phase 5c builds it. That left several questions ADR 0014 didn't answer: when exactly a chat closes, what closing does to the match, what "told" means before push notifications exist (5d), how the cap is counted, and how any of this can be tested without waiting a week.

## Options considered

**When chats close**

1. **Only a scheduled job.** Simple, but Vercel's Hobby plan runs cron jobs once a day, so a chat could stay open up to a day past its deadline, and a late reply would slip in.
2. **Only when someone looks.** Precise for active people, but chats between two inactive people would never close, and the waiting person would never be told.
3. **Both:** close overdue chats whenever either person opens their chats or sends a message, and once a day for everyone else.

**What closing does**

1. Keep the match and mark it closed. Every rule that checks "matched" would then need to check "matched and not closed" too.
2. **End the match exactly as unmatching does** (match and likes removed, messages kept) and record the closure in its own table.

**The cap**

1. Count every match. Liking someone could then fail because of matches you never spoke to.
2. **Count chats with at least one message, and only check it when starting a chat.**

## Decision

- **Turns come from the messages:** it's the turn of whoever didn't send the last one. Before anyone writes, there's no turn and no clock. The rules are a small pure function (`src/chat/turns.ts`) with their own unit tests.
- **The clock runs from the last message.** On your turn you see a nudge from day 3 with "I'm busy this week" and "Close politely". The chat closes at day 7, or day 14 if you said you're busy during this turn. "I'm busy" works once per person per chat, and the other person sees it.
- **Closing happens on access and daily.** Opening the chats list, a chat or sending a message first closes that person's overdue chats, and a Vercel Cron job (`/api/cron/close-chats`, daily) closes everyone else's. Each closure is re-checked under a lock, so the two can never close the same chat twice or close one that just got a reply. The job only runs with `CRON_SECRET`, and refuses without it.
- **Closing ends the match like unmatching.** Match, likes and busy marks go, messages stay for reports, and the chat appears under Safety's ended chats. The person who closed (or who didn't reply) passes on the other, so they leave each other's Discover lists.
- **Closing politely means choosing one of three kind messages.** There's deliberately no free text, so a goodbye can't become a parting shot. The message is kept as an ordinary message too.
- **"Told" means a notice in the app until push arrives.** The Chats page shows closed chats until each person dismisses them: "Maya closed your chat" with her message, "Emma didn't reply within a week… it's not a reflection on you", or "You didn't reply within a week". The chat's own page explains the same. A notice is never shown across a block, because blocking stays silent.
- **The cap is 20 chats with messages, checked only when you send a first message.** Matches cost nothing, replying is always allowed, and receiving a new chat is never refused, so someone can briefly have more than 20.
- **Testers can move their demo chats back in time.** A button on `/demo` shifts a tester's chats with demo profiles 3 days back. Demo profiles now answer only your first message, so both sides of a turn can be tried.

## Consequences

- People who never open the app are still treated fairly: the daily job closes their chats and tells the other person.
- Closing on access adds one query when someone opens their chats or sends a message. It's indexed by pair and cheap at this scale.
- Push notifications for reminders and closures come in 5d. Until then, people only learn about a closure when they open the app.
- ADR 0014's positive signals ("Usually replies within a day") aren't built yet.
- Days are counted in 24-hour periods from the last message, not calendar days in anyone's time zone. That's simpler and fair, but "closes in 1 day" can mean anything up to 24 hours.
- Setting `CRON_SECRET` in Vercel is required for the daily job. Without it the job does nothing, and closures only happen when someone opens the app.
