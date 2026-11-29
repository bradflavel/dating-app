# 0028. Premium: Stripe Checkout, synced subscriptions and server-side entitlements

- **Status:** Accepted. Amended by [0036](0036-likes-you-shows-everyone.md) ("Likes you" shows everyone who liked you)
- **Date:** 2026-11-26

## Context

[ADR 0013](0013-likes-limits-and-monetisation.md) decided what Premium is: convenience only, one published price, with filters, messaging, safety tools and matches never paywalled. This ADR is about how it's delivered: taking payment, knowing who has Premium, and enforcing it.

The hard parts aren't the checkout page. They're:

- **Trust.** Premium must never depend on something the browser says, such as a "payment succeeded" redirect.
- **Webhooks are messy.** Stripe can deliver events more than once, out of order, late or (rarely) not at all.
- **Previews.** Preview deployments sit behind Vercel's login, so Stripe's webhooks can't reach them. They share production's Stripe test account, and start with a copy of production's people ([ADR 0016](0016-database-access-and-migrations.md)).
- **Real money.** This is a portfolio project. It must never be able to charge a real card.

I'm building Premium in three parts: 6a (payments, unlimited likes, "Likes you"), 6b (undo a pass, travel mode) and 6c (saved searches with alerts). This ADR covers the payment and entitlement design they all use.

## Options considered

**Payment UI**

1. **Stripe Checkout (hosted page).** Card details never touch my app, so PCI scope stays at its minimum and no `payment` permission or Stripe script is needed on my pages. Less control over the look.
2. **Embedded Stripe Elements.** A seamless page, but Stripe's scripts run on my origin. That widens the CSP, needs `Permissions-Policy: payment` relaxed, and brings more PCI paperwork.

**Knowing who has Premium**

1. **Apply each webhook's payload directly.** The simplest option, but an older event arriving late overwrites newer state, and a missed event leaves the record wrong until another arrives.
2. **Treat each event as a prompt, then fetch the subscription from Stripe and store what it says now.** Costs one API call per event, but order stops mattering, duplicates are harmless, and any later sync repairs a missed one.
3. **Ask Stripe on every request.** Always correct, but slow, rate-limited, and the app breaks whenever Stripe is unreachable.

**Previews**

1. Expose previews to Stripe using Vercel's protection bypass and a webhook per branch. Fragile, and it spreads a bypass secret around.
2. **Confirm on return:** when Checkout sends the person back, the server fetches that Checkout session from Stripe and syncs it. This works everywhere, and makes production feel instant too.

## Decision

**Hosted Stripe Checkout and the Stripe customer portal, in test mode only.**

- The app only accepts `sk_test_`/`rk_test_` keys. A live key fails validation, so payments are switched off rather than real.
- Cancelling, changing card and invoices all happen in Stripe's portal.
- `Permissions-Policy: payment=()` stays as it is.

**Option 2 for entitlements: events are prompts, and Stripe's current record is the truth.**

- **Prompts.** A sync can be prompted by:
  - a verified webhook (`checkout.session.completed`, `customer.subscription.created`, `.updated` or `.deleted`)
  - returning from Checkout or the portal
  - opening the Premium page, if the stored copy is more than a minute old (so someone who leaves the portal with the browser's back button still sees their change)
  - the daily job, as a safety net for any subscription whose paid period has passed
- **What a sync does.** It fetches the subscription from Stripe and stores its status, period end and whether it's set to cancel. Stripe marks a cancellation either with the older `cancel_at_period_end` flag or, from the portal on newer accounts, with a `cancel_at` date, so both count.
- **One at a time.** Syncs for one person run under a per-person database lock, and each fetches after the previous one finished, so an older answer can't overwrite a newer one.
- **Once per event.** Webhooks are checked against Stripe's signature before anything else. Each event id is recorded in the same transaction as its sync, so a redelivered event is skipped, and a failed sync is retried by Stripe.
- **Signing up again.** Someone who subscribes again gets a new subscription. The stored one is only replaced if the new one grants Premium, or neither does and the new one is newer.
- **Who counts as Premium.** Premium means a status of `active`, `trialing` or `past_due`. `past_due` keeps access while Stripe retries a failed payment; when Stripe gives up, the status changes and Premium ends.

**Every subscription is tagged with its owner and environment.**

- Checkout puts `userId` and `environment` (Vercel's `VERCEL_ENV`) in the subscription's metadata, and sets the Checkout session's `client_reference_id`.
- A sync only stores a subscription whose tags match the person and the environment doing the sync. So:
  - a preview checkout never gives anyone Premium in production
  - one person's Checkout session can't be claimed by someone else
- The return URL is built from the request's host only if that host is one of the app's own known addresses.

**Enforcement lives in the data layer, next to each feature's other rules.**

- `hasPremium()` is checked inside the like transaction to skip the daily limit. The per-minute anti-abuse limit still applies to everyone.
- `likesYou()` is the only function that can list the people who liked you. It returns just a count without Premium.
- Pages never decide this.

**What Stripe receives.** The person's app id and their email (to pre-fill Checkout). Card details go only to Stripe.

**"Likes you"** lists people who liked you, whom you can see in Discover (so you can like them back) and haven't answered yet.

- Everyone sees the count. Premium sees who.
- The free screen says plainly that matching works the same without it.

## Consequences

- Premium is correct even when webhooks are delayed, duplicated or out of order, and it works on previews without any webhook.
- Every webhook costs one Stripe API call. That's fine at this scale. At high volume I'd fetch only for events whose payload is older than the stored record.
- Each sync holds a database transaction open during one Stripe API call (with a 10-second timeout). That's acceptable here, but it's something to keep short.
- Two Checkout sessions opened at once could create two subscriptions. Only one is stored, and the other would show in Stripe. I accept that for test mode, and the Premium page sends existing subscribers to "Manage" instead.
- There's no account deletion yet. When it's built, it must cancel the Stripe subscription first (see the roadmap).
- Setup needs a Stripe test account, one product with one price, a webhook endpoint for production, and a saved customer-portal configuration. The secret key, price id and webhook secret live in Vercel's environment variables.
