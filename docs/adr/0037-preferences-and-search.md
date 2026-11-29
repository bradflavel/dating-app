# 0037. Separate preferences from search

- **Status:** Accepted. Amends [0012](0012-discovery-without-hidden-ranking.md) and [0020](0020-discover-mutual-visibility-and-demo-profiles.md)
- **Date:** 2026-11-29

## Context

Since Phase 4, Discover has shown two people to each other only if each fits the other's filters ([ADR 0012](0012-discovery-without-hidden-ranking.md), [ADR 0020](0020-discover-mutual-visibility-and-demo-profiles.md)). The aim was good: nobody is shown to people who'd never consider them.

But the filters did two jobs at once: what you're browsing right now, and who you're open to. People change their age range or distance several times a day. Under that rule, each change made them appear in and disappear from other people's results. Something as trivial as moving a slider decided whether someone could find you.

Other dating apps solve this by separating the two:

- **Preferences** are fairly fixed: who you're open to.
- **A search** is free to change.
- **A checkbox** on the search decides whether to respect other people's preferences.

Take a 27-year-old woman who prefers 28–36 but browses 25–40. A 26-year-old searching 26–30 only sees her if they choose to look beyond her preferences.

## Options considered

1. **Keep the two-way filters.** Simple, but visibility flickers with every slider change.
2. **Separate preferences and search, with everything soft.** Unticking the box would also show people whose gender preference you don't fit.
3. **Separate preferences and search, with gender always respected.** Age and distance are soft; gender works both ways, always.
4. **Make looking beyond preferences a Premium feature.**

## Decision

Option 3, free for everyone.

- **Preferences** (Profile → "Who you're open to", and the "Your preferences" card on Filters) are who you're open to: genders, an age range and a distance. They decide who you're shown to. They're the existing columns, so nothing changes for anyone on the day this ships.
- **The search** (the Filters screen) is what you're browsing now: genders, an age range and a distance. It starts as your preferences. Changing it changes only your own results, never who finds you. Its genders must stay within your preferences: you can't search for people you've said you aren't open to. Saved searches and alerts follow the search.
- **"Only show people whose preferences I fit"** is ticked by default. When ticked, the other person's age and distance preferences must fit you too, so it behaves like before minus the flickering. Unticking shows everyone in your search, with a "Beyond their preferences" chip in Discover.
- **Gender always works both ways.** Nobody is ever shown to people of a gender they aren't open to, whatever anyone's search or checkbox says. Age and distance are things people fine-tune. Gender is who someone is open to at all, and overriding it causes real harm. A common example: men searching for women who only date women, to ask for a threesome with their partner. Lesbian and bisexual women, gay men and trans people are often targeted this way. This rule makes their preference a guarantee, not a suggestion each searcher can untick.
- **Lifestyle dealbreakers are unchanged** and still work both ways ([ADR 0021](0021-deeper-filters-and-dealbreakers.md)). Marking one is already a deliberate choice.
- **It's all free.** The Filters screen promises every filter is free, and charging people to see those who wouldn't pick them fits badly with the app's safety stance ([ADR 0013](0013-likes-limits-and-monetisation.md)).

**How it's enforced:** `inSearch` in `src/discovery/data.ts` replaces `mutuallyVisible` as the one visibility rule. Profiles, photos, liking, Discover, alerts and the authorization suite all go through it. Search columns are null until someone changes their search, meaning "the same as my preferences". Changing your preferences, or "Show me" during onboarding, drops any search gender you're no longer open to. The database checks search ages and distances the same way it checks preferences.

## Consequences

- **No more flickering:** changing a search never hides anyone.
- **Visibility is no longer always mutual.** With the box unticked, you can see someone who can't see you. They can still find you if you fit their search and they've also chosen to look wider. Profile pages say so ("You're outside her preferences, so she may not see you"), and cards only claim "You fit their preferences" when it's true.
- **More likes from outside people's preferences.** They're easy to pass on, and blocking still hides someone completely.
- **Trilateration protections are unchanged:** coarse locations with a private offset, limited location changes, and distance in fixed steps ([ADR 0031](0031-privacy-hardening-after-review.md)).
- **Tests:** the authorization suite checks that a search never hides you, that age and distance preferences apply unless you untick the box, that gender can't be overridden (including for profiles, photos and likes), and that a search stays within your preferences.
