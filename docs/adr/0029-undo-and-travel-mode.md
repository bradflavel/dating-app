# 0029. Premium: undo a pass and travel mode

- **Status:** Accepted, amended by [0039](0039-travel-map.md)
- **Date:** 2026-11-26

## Context

[ADR 0013](0013-likes-limits-and-monetisation.md) lists undo a pass and travel mode as Premium features. [ADR 0028](0028-premium-payments-and-entitlements.md) covers how Premium is paid for and checked. This is Phase 6b. Both features touch the visibility rule ([ADR 0020](0020-discover-mutual-visibility-and-demo-profiles.md)), which every part of the app depends on, so they need care.

## Options considered

**Undo a pass**

1. **"Rewind" only:** bring back the last card in swipe. Familiar, but it doesn't help someone who passes in the list and changes their mind later.
2. **Undo any pass, from the person's profile, plus swipe's rewind for the last one.** Covers both cases with one rule underneath.

**Travel mode**

1. **Search another city without appearing there.** People in that city could be liked by someone they can't see, which breaks mutual visibility.
2. **Move the person to the other city for Discover, both ways.** They search there and can be found there. Visibility stays mutual.
3. **Free-text city search with a geocoding service.** Any place, but every search is sent to a third party, and the results can be more precise than home locations are stored.
4. **A fixed list of cities, stored as the city centre.** No third party, no precision beyond a city, but limited to the list.

**Switching travel off when Premium ends**

1. A job clears travel cities when subscriptions lapse. It's one more thing that can fail or run late.
2. **The visibility rule only uses the travel city while Premium is active.** It switches off the moment Premium does, with nothing else to run.

## Decision

**Undo a pass: option 2.**

- **Who can undo:** Premium only, and only for someone the person can still see in Discover. So a block, a suspension or a filter change since the pass can't be undone around.
- **How it works:** undoing deletes the pass, so they're undecided again and can be liked.
- **Rewind in swipe:** brings back the most recent pass and shows that person first.
- **Free users** see the same button with a crown, linking to the Premium page.
- **Telling people:** nobody is ever told about a pass or an undo.

**Travel mode: options 2, 4 and 2.**

- **Choosing a city:** pick one from a fixed list of Australian and New Zealand cities. I chose those for now because the demo profiles and early users are there, and adding a city is a one-line change.
- **Where you are:** while travelling with active Premium, your place for Discover (distance, the distance filter both ways and ordering by distance) is that city's centre. Otherwise it's your rounded home location. This is one expression in the visibility rule, so the list, profiles, photos, likes and chat all agree.
- **Marked as visiting:** travellers are shown as "Visiting {city}" on cards and profiles, so locals know they're not there yet. Your home location is never changed or shown.
- **Lapsed Premium:** a lapsed subscription takes the person home straight away. Stopping travel never needs Premium.
- **Demo profiles:** for testers, they're created around the travel city while travelling, so travel mode can be tried on its own.

## Consequences

- **Speed:** the distance check now runs on an expression (travel city or home), so it can't use the location index directly. At this scale that's fine. At larger scale I'd store an "effective location" column that's updated when travel or Premium changes, and index that.
- **Rematching:** undo works on any pass, including the pass that an unmatch or a closed chat records. Someone could undo it and like that person again, but the other person still has to like them back, so nobody is matched against their wishes.
- **City list:** the list is short. Travel to other countries needs more cities added. The demo profiles also need to be near the chosen city to show anyone.
- **Tests:** these cover both rules: Premium and visibility for undo, and both-way visibility, the "visiting" label and switching off on lapse for travel.
