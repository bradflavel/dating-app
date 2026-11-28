# 0030. Premium: saved searches and new-people alerts

- **Status:** Accepted
- **Date:** 2026-11-28

## Context

The last Premium feature in [ADR 0013](0013-likes-limits-and-monetisation.md) is "saved searches with alerts when new people match". Every filter is free, and that doesn't change. What Premium adds is convenience: keeping several sets of filters, and being told when someone new fits.

Two things make this harder than it looks:

- **Filters work both ways.** "Show me" and age decide who sees you, not just who you see ([ADR 0020](0020-discover-mutual-visibility-and-demo-profiles.md)).
- **Some filters are only allowed in some cases.** You can only filter on things you've answered yourself, and religion and politics also need consent ([ADR 0021](0021-deeper-filters-and-dealbreakers.md)). Answers and consent can change after a search is saved.

## Options considered

**What a saved search is**

1. **A preset you switch to:** using it replaces your current filters.
2. **A separate query that runs alongside your filters.** You'd see results for a search that isn't the one deciding who sees you, so the results wouldn't be mutual.

**What alerts watch**

1. **Every saved search, separately.** This runs up to five extra searches per person per day, using filters that aren't in effect. As above, the people found might not be able to see you.
2. **The search you're using.** It's always mutual and accurate, and costs one count per person per day. To get alerts for another search, you switch to it.

**What counts as "new"**

1. **Anyone who now fits and didn't before.** That includes people who changed their filters or moved, which needs a snapshot of who fitted yesterday.
2. **People who finished joining since the last check, fit your search, and you haven't liked, passed or matched.** It's simple, cheap and easy to explain.

## Decision

- **Saved searches are presets (option 1).**
  - Up to five per person, named.
  - Each one is a copy of every Discover filter.
  - Saving under an existing name updates that search.
  - Using one saves its filters through the same code as the filters page, so every rule is checked again. Anything you can no longer filter on (a changed answer, withdrawn consent, a removed interest) is left out, and you're told how many filters were left out.
- **Alerts watch the search you're using (option 2) and count people who joined since the last check (option 2).**
  - A single "Tell me when new people fit my search" switch.
  - The daily job counts new people for everyone with alerts on and active Premium, and sends one push: "3 new people fit your search". It never names anyone, consistent with [ADR 0026](0026-realtime-signals-and-push-notifications.md).
  - Each check claims its time window in the database before counting, so two runs can't both send it.
  - Turning alerts on starts counting from that moment.
- **Without Premium:**
  - Saved searches can't be created or used, and alerts pause.
  - Your saved searches are kept, ready for when Premium returns.
  - Deleting a search or turning alerts off never needs Premium.
- **Demo testers** get a "Check my search alert now" button on `/demo`, so alerts can be tried without waiting for the daily job.

## Consequences

- **Phase 6 is done.** Every Premium feature in ADR 0013 now exists, and every one is checked on the server.
- **Who counts as new:** someone who started fitting your search by changing their own filters or moving isn't announced. They still appear in Discover. If people miss that, I'd store a daily snapshot of who fitted per person and announce the difference.
- **Alerts for other searches:** you have to switch to a search to get its alerts. The Saved searches page says so.
- **Timing:** the daily job runs once in the morning in Sydney, so alerts arrive then.
