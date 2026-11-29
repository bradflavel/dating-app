# 0012. Search-first discovery with no hidden ranking

- **Status:** Accepted. Amended by [0037](0037-preferences-and-search.md) (preferences and search are separate)
- **Date:** 2026-11-23

## Context

My first design (v1 in Figma) used the genre-standard swipe deck. Reviewing it, I realised it looked like every other swipe app, and that it carried over the thing I dislike most about them: an opaque algorithm deciding who I get to see. On mainstream apps it often feels like being "nerfed", shown only the people a hidden desirability score thinks are in my league.

I want people to see **everyone who fits what they're looking for**, and to understand why someone is in front of them.

Apps rank people secretly for a real reason, though. If everyone sees everyone, the most popular profiles are flooded with likes and many others get almost none. Any alternative has to deal with that openly.

## Options considered

1. **Swipe deck with a hidden ranking algorithm** (the industry norm). Proven engagement, but it's opaque, frustrating for many users and indistinguishable from competitors.
2. **Curated daily picks** (a small, finite set chosen for you). Calm and anti-addictive, but still an algorithm choosing on your behalf, the opposite of what I want.
3. **Search-first: a filtered list of everyone who matches, with sorting the user chooses**, plus an optional swipe mode for people who like that interaction.

## Decision

I chose option 3:

- **Discover is a list by default** of every active person who fits your filters. Swipe mode is a toggle, not the main experience.
- **Sort is the user's choice:** most in common (default), nearest, newest, recently active. No hidden desirability score exists anywhere in the system.
- **Mutual filters:** you only appear to people whose filters you also fit. This is how I handle the flooding problem openly. Popular profiles only receive likes from people they'd consider, and nobody is pushed down by a secret score.
- **"Why you're seeing this person"** appears on every result and profile (shared interests, shared goals, distance, "you fit their filters too").
- **The only automatic rule is hiding inactive profiles** (not opened in a set number of weeks), and it's stated openly. Inactive people aren't really available.
- **A plain-English "How matching works" page** in the app describes all of the above.

## Consequences

- The product is visibly different from swipe apps, which fixes the "Tinder clone" problem at the level of the core interaction, not just the visuals.
- Matching logic becomes simple, explainable queries (filters, distance, sorting) instead of a black-box model. That's easier to test, audit and defend.
- Mutual filtering needs efficient two-way queries: "people I'd see who would also see me". This shapes the Phase 3/4 schema (indexed preference columns, PostGIS distance) and needs performance testing with seeded data in Phase 7.
- Some engagement tricks are deliberately given up (infinite deck, variable-reward swiping). I accept lower "time in app" as a consequence of respecting users' time.
