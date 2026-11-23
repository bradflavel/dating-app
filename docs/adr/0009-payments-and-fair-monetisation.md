# 0009. Freemium subscriptions with Stripe and a "fair monetisation" policy

- **Status:** Superseded by [0013](0013-likes-limits-and-monetisation.md)
- **Date:** 2026-11-22

## Context

The app must show a credible business model. Many dating apps are criticised for monetising frustration: throttling likes, hiding matches behind paywalls, and nudging users to pay to fix problems the product created. Avoiding that is a deliberate product position I'm taking, and a differentiator.

## Options considered

1. **Ads.** Weak revenue at small scale, and ads around intimate data are a privacy liability.
2. **Pay-per-action (boosts, super-likes) as the main model.** High revenue per user, but it relies on manipulative design.
3. **Freemium subscription that sells convenience and extras, never core fairness.**

## Decision

I chose a **freemium subscription** via **Stripe Checkout and the Customer Portal** (test mode for the portfolio):

- **Free:** create a profile, swipe, match and chat, with core filters (distance, age, gender) and generous daily limits.
- **Premium:** advanced filters (height, intentions, interests, etc.), undo the last swipe, travel mode (set a location), see who liked you, and more daily curated picks.
- **Never paywalled:** messaging your matches, safety tools (block/report), and seeing your existing matches.

Entitlements are stored in the app's database, updated only by **verified Stripe webhooks**, and checked **on the server** for every premium action.

## Consequences

- A clear, defensible monetisation story for reviewers.
- Webhooks must be verified (signature), idempotent and handle out-of-order events.
- Stripe Checkout keeps card data entirely off the app's servers.
