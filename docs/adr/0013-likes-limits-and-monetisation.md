# 0013. Generous like limits, free filters and convenience-only Premium

- **Status:** Accepted. Supersedes [0009](0009-payments-and-fair-monetisation.md)
- **Date:** 2026-11-23

## Context

[ADR 0009](0009-payments-and-fair-monetisation.md) proposed a freemium model where advanced filters were a Premium feature. After redesigning discovery around filters ([ADR 0012](0012-discovery-without-hidden-ranking.md)), that no longer makes sense: deep filtering is the product's main selling point, and paywalling it would be the kind of throttling I'm trying to avoid.

I also want free usage to be clearly more generous than mainstream apps. On Tinder, in my experience, the free like limit is around 200 a day. For many users, especially men on mainstream apps, a large number of likes produces very few matches.

## Options considered

1. **Keep 0009:** advanced filters paid, standard like limits. Strong upgrade pressure, but it contradicts the product's purpose.
2. **Everything free, unlimited likes.** Maximally generous, but no business model, and unlimited likes devalue a like for the person receiving it (mass liking floods popular profiles) and invite bots.
3. **Generous free tier with transparent limits; Premium sells convenience only.**

## Decision

I chose option 3:

- **Likes:** 250 per day free, with a visible counter that resets daily, so there's no hidden limit. **Unlimited on Premium.**
- **Anti-abuse for everyone (including Premium):** a server-side rate limit on likes per minute, to stop bots and scripted mass-liking.
- **All filters are free**, including dealbreakers and preferences.
- **Premium:** unlimited likes, see who likes you, saved searches with alerts when new people match, travel mode (search another city), and undo a pass.
- **Never paywalled:** filters, messaging your matches, safety tools (block, report, close politely), and seeing your existing matches.
- **One price for everyone,** published openly. No pricing by age, gender or location. Delivery is still Stripe Checkout in test mode, with entitlements updated only by verified webhooks and checked on the server for every premium action (unchanged from 0009).

The 250 figure is a starting point. It's a config value I can change without a code change.

## Consequences

- Fewer reasons to upgrade than a throttling model. I'm betting that "see who likes you" and saved-search alerts are strong enough on their own. For a portfolio project, the clarity of the stance matters more than revenue.
- Like limits and the per-minute rate limit need server-side enforcement with tests, and a clear UI state when the daily limit is reached.
- The Filters screen no longer shows locked premium filters. The Premium screen now explicitly says what stays free.
