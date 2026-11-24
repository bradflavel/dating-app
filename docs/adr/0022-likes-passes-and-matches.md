# 0022. Likes, passes and matches

- **Status:** Accepted
- **Date:** 2026-11-24

## Context

[ADR 0013](0013-likes-limits-and-monetisation.md) set the product rules for likes: 250 a day free with a visible counter, unlimited on Premium, and a per-minute rate limit for everyone. Phase 4c builds likes, passes and matches. That needed decisions on what "a day" means, who can be liked, what a match unlocks, and how to keep the limit and matching correct when requests arrive at the same moment.

## Options considered

**"250 a day":** reset at midnight (needs each person's time zone, and allows 500 likes in two minutes either side of midnight) or **a rolling 24 hours**, where each like comes back 24 hours after it was used.

**Who can be liked:** anyone whose id you know, or **only people you can currently see in Discover**.

**Concurrency:** count likes and check for a like back without locking (simple, but two requests at once can pass the limit or both miss the match), or **lock both people's rows, in a fixed order, for the length of the like**.

## Decision

- **A rolling 24 hours.** The counter on Discover shows likes left, and the app says plainly that each like comes back 24 hours after it was used. There's no time zone to know and no midnight burst. The limit stays a config value.
- **You can only like or pass people you can see in Discover**, using the same visibility rule as everything else ([ADR 0020](0020-discover-mutual-visibility-and-demo-profiles.md)). A made-up or guessed id gets "not available", so likes can't be scripted at arbitrary people.
- **A like back creates a match** in the same transaction, stored once per pair with the ids in a fixed order, which a check constraint enforces. Liking again is harmless.
- **Both people's profile rows are locked, in id order, while a like is processed.** That serialises one person's likes, so racing requests can't pass the limit, and it makes two people liking each other at the same instant see each other's like, so the match is never missed. A test reproduces that race. Without the second lock it fails, and with it it passes.
- **Passing is private.** It takes someone out of your Discover list, they aren't told, and they can still see you. A pass can't be liked away, because undoing a pass is a Premium feature (ADR 0013, Phase 6).
- **A match opens an "It's a match" pop-up over the page you liked from,** rather than taking you to another screen, so browsing isn't interrupted. It offers "View profile" or "Keep browsing" ("Send a message" comes with Phase 5).
- **Discover is a search, so acting on someone doesn't remove them by default.** People you've liked or matched stay in the results, marked "Liked" or "Matched", unless you switch on "Hide people I've liked or matched with". People you've passed on are hidden unless you switch on "Show people I've passed on", which shows them marked "Passed", read-only. I first built it so everyone you'd acted on disappeared, then changed my mind before merging: results that silently shrink make a search feel broken. Passes stay hidden by default, because otherwise the pass button would appear to do nothing. Swipe mode (4d) is where "judged people disappear" belongs, since a deck is a queue. Matches are also listed in the new Matches tab.
- **A match outlives filter changes.** Matched people can always see each other's profile and photos, even if one of them later changes their filters. This is a deliberate exception to the visibility rule, kept in the same place (`canSee` in `src/discovery/data.ts`). Unmatching and blocking come with Phase 5's safety tools.
- **The per-minute rate limit** (30 likes and passes a minute) applies to everyone, Premium included, as ADR 0013 says.
- **"See who liked you" stays a Premium feature** (Phase 6). Until then, you only learn about a like when it becomes a match.
- **Demo profiles:** about a third of each demo batch has already liked the tester, so matching can be tried on production.

## Consequences

- With a rolling window, likes trickle back rather than all at once. That's a little less "your likes reset at midnight", but simpler and fairer.
- Locking two rows per like adds a little contention. That's fine, because a person's likes are rare compared with how long a transaction takes.
- Matches currently lead nowhere except the profile page. Messaging (Phase 5) builds on the matches table, and the closure rules from ADR 0014 apply there.
- Liked people can still drop out of view if their filters change before they like back. That's fine: until it's mutual, a like is only an intention.
