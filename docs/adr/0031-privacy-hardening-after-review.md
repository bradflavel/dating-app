# 0031. Privacy fixes from the Phase 7a review: location, hidden values, "Likes you" and logs

- **Status:** Accepted. Amends [0018](0018-profile-data-location-and-consent.md) and [0021](0021-deeper-filters-and-dealbreakers.md). Amended by [0036](0036-likes-you-shows-everyone.md) ("Likes you" shows everyone) and [0039](0039-travel-map.md) (30 location changes a day)
- **Date:** 2026-11-28

## Context

The Phase 7a security review ([review-2026-11.md](../security/review-2026-11.md)) found that three earlier decisions protected less than they claimed.

1. **Location.**
   - [ADR 0018](0018-profile-data-location-and-consent.md) rounds stored locations to about 1 km and said that, with coarse distance labels, this prevents trilateration. It doesn't fully.
   - Location could be changed as often as anyone liked. By moving their own point one grid step at a time and watching when someone's label changed (or when they dropped out of a 2 km filter), a person could trace a circle around someone's cell and find it to within about ±555 m.
   - The labels add nothing. Rounding was the only protection, and a stalker only needs a few dozen readings.
2. **Hidden religion and politics.**
   - [ADR 0021](0021-deeper-filters-and-dealbreakers.md) accepted that a values dealbreaker "implies something", and said the consent wording covered it. In practice it was worse.
   - Anyone could give themselves a religion (nothing checks it), set a religion dealbreaker, and split the options in half a few times. That reveals everyone's hidden answer.
   - The consent text only said "used for matching", which doesn't tell people that.
3. **The free "Likes you" count** followed the viewer's own filters. Narrowing them and watching the count change could identify a liker without paying.
4. **Logs.** Drizzle puts every query's values into its error messages, so a failed save could write someone's religion, location or message text into the server logs.

## Options considered

**Location**

1. **Only limit how often location can change.** Slows the attack down from minutes to weeks, but doesn't stop it.
2. **A random offset on every save.** Someone who saves from home several times would create several points scattered around home, and their average gives home away.
3. **A fixed, private offset per person, plus the change limit.** Everything anyone can measure is about a point 400–1,000 m from the real one. Measuring more doesn't help, because the point never moves. It costs a little accuracy, which a dating app can afford.
4. **A coarser grid (2–3 km).** Simpler, but makes every distance worse for everyone, including nearby matches.

**Hidden values**

1. **Better consent wording only.** Honest, but leaves the leak open.
2. **Hidden means not matched.** If you don't show your religion or politics, they aren't used for matching at all. Filtering on them also requires showing your own, which keeps the reciprocity rule from [ADR 0015](0015-sensitive-profile-data-and-filters.md). A dealbreaker can then only ever find people who chose to show their answer, so it reveals nothing hidden.

## Decision

- **Location:** option 3.
  - Each person's position is shifted by a fixed 400–1,000 m, in a direction derived from an HMAC of their id with the server secret, then rounded to the grid.
  - Location can change at most 6 times a day, and other profile edits 30 times an hour.
  - Travel mode was already limited to city centres. Its changes now share a Premium settings limit.
- **Hidden values:** option 2.
  - Religion and politics are used for matching only while they're shown on the profile. To filter on them, you show yours.
  - Unticking "show" removes your values filters, including in saved searches. Withdrawing consent does too, as [ADR 0021](0021-deeper-filters-and-dealbreakers.md) promised.
  - The consent text now explains this, and the consent policy version is bumped to `2026-11-28`.
- **"Likes you":**
  - The free count includes everyone waiting for an answer, whatever the viewer's filters are. Blocked and suspended people never count, and demo profiles only count for testers.
  - Premium lists the people it can show, and says how many more are outside your filters.
- **Logs:**
  - Errors logged on the server go through a redactor, installed at start-up through Next.js instrumentation. Database errors are reduced to their Postgres code and constraint name.
  - The notification logger records only the error's name.

## Consequences

- **Distances:** people now appear slightly further or nearer than they are, by up to about 1 km. Labels already said "Under 2 km" and "About 15 km", so the change is within what the labels promised.
- **Existing locations** were stored without the offset. They pick it up the next time each person updates their location. With no real users yet, I'm not migrating them.
- **Tracing someone** to their stored point now takes over a week of location changes, and only finds a point up to a kilometre from where they are.
- **Values:** people who keep their values private can no longer use values filters, and nobody can filter them by values. That's less matching on sensitive data. It's in keeping with treating it as special-category data.
- **"Likes you":** a free user can still learn something by passing on people one at a time and watching the count drop. Passes are limited, and each one costs the user that person, so I accept it.
- **The photo route** still answers "can I see this person?" as fast as Discover does. With location and filter changes limited, it no longer speeds up either attack, so I've left it without a separate limit (see the review).
