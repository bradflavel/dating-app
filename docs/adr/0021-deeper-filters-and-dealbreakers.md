# 0021. Deeper filters: preferences, mutual dealbreakers and "filter only what you share"

- **Status:** Accepted. Amended by [0031](0031-privacy-hardening-after-review.md) (hidden values are never matched)
- **Date:** 2026-11-24

## Context

[ADR 0015](0015-sensitive-profile-data-and-filters.md) promised filters on interests, personality, lifestyle, family plans, body type and values, each as either a dealbreaker or a preference. It also set a reciprocity rule: you can only filter on a field you've answered yourself. Phase 4b builds them on top of the single visibility rule from [ADR 0020](0020-discover-mutual-visibility-and-demo-profiles.md).

The open questions were what happens to people who haven't answered, whether dealbreakers should be mutual, what to do when someone later clears an answer or withdraws consent, and how much a match reveals about religion or politics someone chose not to show.

## Options considered

**Unanswered fields under a dealbreaker:** treat them as a match (generous, but it lets people avoid every dealbreaker just by not answering), add an "include people who haven't said" switch per filter (more UI), or **treat them as no match**, and say so.

**Dealbreakers:** one-way (I hide you, but you can still see me and like me), or **mutual**, in line with every other filter in Discover.

**Changed answers:** keep filters and ignore them at query time (stale data lingers, including preferences about other people's religion after consent is withdrawn), or **delete the filters that no longer qualify, in the same transaction as the change**.

## Decision

- **Every filter is a set of accepted answers plus a "Dealbreaker" switch.**
  - **Off:** people who match are sorted higher. "Most in common" counts shared interests plus matched preferences.
  - **On:** only people who match are shown, and people who don't match don't see you either. Dealbreakers go into the one visibility rule in both directions, so a test can still check every pair is symmetric.
  - **Unanswered never matches a dealbreaker.** The filters screen says so plainly.
- **You can only filter on what you've answered yourself, and interests only from your own.** This is checked when filters are saved. Changing your own answer removes filters you no longer qualify for in the same transaction: clearing an answer, choosing "Prefer not to say", dropping an interest, or withdrawing consent for religion and politics. Withdrawing consent therefore also deletes your preferences about other people's values.
- **Religion and politics filters need your own consented answer,** and they only ever match people who consented too, because nobody else's answers are stored (ADR 0018). The consent wording already says "used for matching".
- **Reasons never name hidden values.** "Matches what you're looking for" lists the person's matching answers ("Never smokes, Wants kids"), but only names religion or politics if that person chose to show them.
- **Personality uses one set of bands everywhere:** under 35 introvert, over 65 extrovert, ambivert between. They're defined once in `src/profile/options.ts`, and a test checks the database query agrees with it.

## Consequences

- **A dealbreaker on religion or politics still implies something.** If I filter for "Christian" and someone appears, I can infer their answer even if they hid it. That's inherent in "match on it without showing it" (ADR 0015), and covered by the consent wording. It's the reason the reasons panel never spells it out, and why both people must have consented.
- **Dealbreakers shrink the pool on both sides.** That's deliberate, and the same trade as ADR 0012's mutual filters.
- **More `not exists` subqueries per candidate.** That's fine at this scale and goes into Phase 7's load test alongside the distance query.
- **Height and "what you're looking for" aren't filters yet.** Height needs a range control. "Looking for" (relationship goals) isn't collected yet. Both can be added without changing this design.
