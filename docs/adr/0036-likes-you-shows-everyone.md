# 0036. "Likes you" shows everyone who liked you

- **Status:** Accepted. Amends [0028](0028-premium-payments-and-entitlements.md) and [0031](0031-privacy-hardening-after-review.md)
- **Date:** 2026-11-29

## Context

Discover only shows two people to each other if each fits the other's filters ([ADR 0012](0012-discovery-without-hidden-ranking.md), [ADR 0020](0020-discover-mutual-visibility-and-demo-profiles.md)). Premium's "Likes you" list used the same rule ([ADR 0028](0028-premium-payments-and-entitlements.md)). It listed only people who liked you and would appear in your Discover. Everyone else waiting was counted under "outside your filters" ([ADR 0031](0031-privacy-hardening-after-review.md)).

Trying the app at a realistic size (Phase 7e) showed what that means in practice. With my filters as wide as they go, my Likes page said that 146 people who liked me weren't shown. They were hidden by their own filters, not mine, which the page didn't explain. More importantly, it wasn't what I expected from Premium.

A like is a different thing from a search result. Someone telling you they're interested is worth seeing, whatever either of you set as preferences for browsing. Paying to see who likes you and then not seeing some of them feels broken.

## Options considered

1. **Keep the two-way rule.** It's consistent with Discover, but it hides likes that Premium promises to show.
2. **Ignore my filters only.** Show likers whatever my filters say, but hide anyone whose own filters no longer include me. That respects a later change of mind, but the person still liked me and the like still stands. They'd also be hidden for reasons the page can't explain without revealing their filters.
3. **Show everyone who liked you**, keeping only the rules that protect people: blocks, suspensions, unfinished profiles, people without a photo, people away for over a month, and the demo rule.

## Decision

Option 3, for Premium.

- **The list:** "Likes you" lists everyone waiting for an answer, whatever either person's filters say. Cards and profiles only claim "you fit each other's filters" when that's true. Otherwise they say "Liked you".
- **Access:** with Premium, you can open a liker's profile, see their photos, and like them back (making a match) or pass. This is a new branch in the central visibility rule (`premiumLiker` in `src/discovery/data.ts`), checked in SQL with the Premium check inside it. Liking, passing and undoing a pass go through `canDecideOn`, which allows Discover's rule or this one.
- **Without Premium:** nothing changes for free users. They see the count and nothing else. If someone who liked you were visible without Premium, a free user could test whether a particular person liked them by trying to open that person's profile.
- **The count:** it uses exactly the same rule as the list, so it always matches what Premium shows. It never depends on the viewer's filters, so the protection from ADR 0031 holds.
- **Discover is unchanged:** it still only shows people who fit each other's filters.

## Consequences

- Premium does what it says, and the "outside your filters" note is gone.
- **Liking someone outside your filters:** it can now happen, but only someone who liked you first, and only with Premium. They see the match like any other. Matches already keep seeing each other whatever their filters ([ADR 0022](0022-likes-passes-and-matches.md)).
- **Someone who has since changed their filters to exclude you** can still appear, and can still be matched with, because their like stands until they act on it. I accept that. Unliking isn't a feature yet, and blocking still removes someone completely.
- **Inactive people stay hidden,** so nobody matches with someone who has left.
- **Tests:** the authorization suite covers who's listed and who's hidden (blocked, inactive), and what free and Premium people can open and like. It also shows that liking back makes a match.
