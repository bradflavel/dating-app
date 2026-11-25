# 0027. Discover views: list, grid and swipe

- **Status:** Accepted
- **Date:** 2026-11-25

## Context

[ADR 0012](0012-discovery-without-hidden-ranking.md) made Discover search-first, with swiping as an option rather than the whole app. Phase 4d adds that option, plus a photo grid, since people browse in different ways. The questions were what each view is for, what swiping shows, and where the choice is kept.

## Options considered

**What swipe shows**

1. **The same results as the list,** including people already liked or matched. Every card would then need a different action depending on what you'd done.
2. **Only people you haven't decided on yet.** Each card asks one question, like or pass, which is the point of swiping.

**Where the choice is kept**

1. In the browser. It's lost when switching devices, or in the Home Screen app, which has its own storage.
2. **On the account,** so every device opens the same view.

## Decision

- **Three views, one set of results.** All three use the same visibility rule, filters and sort order (ADR 0012, ADR 0020). Only the presentation changes, so no view can show anyone the others wouldn't.
  - **List** is unchanged: cards with reasons and like/pass buttons.
  - **Grid** shows photos two to a row with name, age and distance. Tapping opens the profile, where the decision is made.
  - **Swipe** shows one person at a time: drag right to like, left to pass, or use the buttons below.
- **Swipe only shows people still to decide on,** whatever "show passed" or "hide liked" say. People you've liked or matched stay in List and Grid, marked.
- **Swipe uses the same like and pass rules** as everywhere else (the daily allowance, no undoing a pass, matches found under a lock). The buttons and the drag share one hook, so they can't behave differently.
- **The buttons are always there,** so swiping is never the only way to decide. A drag only counts once it's mostly sideways and past a threshold, so scrolling and small slips don't decide anything, and a short drag springs back. Motion respects the reduced-motion setting.
- **The swipe card is sized to the screen,** with details over the photo, so the buttons are visible without scrolling on small phones too.
- **The view is saved on the account** (`profiles.discover_view`) and switches straight away, before the server confirms.

## Consequences

- Swipe loads one person per screen. After each decision the page refreshes for the next, which costs a request per person but keeps every decision on the server.
- An accidental pass in Swipe can't be undone without Premium (ADR 0013). The pass button is plain and the drag needs a deliberate movement, but this is the trade-off of a fast swipe view.
- Grid has no like buttons, by design: deciding happens with the full profile in view.
- **The per-minute limit on likes and passes rose from 30 to 60** (it was set in [ADR 0022](0022-likes-passes-and-matches.md)). Testing showed a quick swiper reaches 30 in a minute. Sixty is still far below what a script would need to matter, and the daily allowance is unchanged.
