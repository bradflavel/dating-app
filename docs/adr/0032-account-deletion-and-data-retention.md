# 0032. Account deletion and data retention

- **Status:** Accepted
- **Date:** 2026-11-28

## Context

Until now nobody could delete their account, which the [security review](../security/review-2026-11.md) flagged as the biggest gap before real users. Privacy law (the Australian Privacy Principles, and GDPR's right to erasure for anyone in the EU) expects people to be able to remove their data. Deleting an account touches more than the database:

- Photo files in Vercel Blob.
- Stripe: a live subscription that would keep charging, plus a customer record with an email address and a saved card.
- Evidence that has to survive: reports, which a harasser could otherwise erase by deleting their account, and suspensions.

Three related gaps were on the roadmap:

- Resolved reports were kept for ever.
- Photo files could be orphaned when deleting from storage failed.
- The daily job's runs couldn't be checked afterwards, because Vercel's Hobby plan keeps logs for an hour.

## Options considered

**Deleting the account**

1. **Soft delete:** mark the account deleted and keep the rows. Easy to undo, but personal data stays, which defeats the point.
2. **Hard delete in one step, with Stripe and storage first.** The data really is gone.

**Evidence**

1. **Delete reports with the account.** Simplest, but a person who's been reported could make the evidence disappear.
2. **Keep reports (they have no foreign key to accounts) under a retention limit.** Kept until a moderator resolves them, then for a year.

**Orphaned files**

1. **Delete files transactionally with the database.** You can't make a database transaction and a storage call atomic.
2. **Delete files best-effort, then have a daily clean-up remove any file no record points to.**

## Decision

**Deleting an account (option 2)**, from the Profile tab. You confirm by typing "delete". The steps, in order:

1. **Premium:**
   - Premium is cancelled in Stripe immediately, not at the end of the period.
   - In production, the Stripe customer is deleted too, which removes their email and saved card from Stripe.
   - Only a subscription tagged with this environment is cancelled. A preview's database holds copies of production's, which it must never touch.
   - If Stripe can't be reached, **nothing is deleted**. An account must never disappear while still being charged.
2. **Photo files** are deleted. If storage fails, deletion carries on, and the daily clean-up removes the files later.
3. **The account row** is deleted. Everything that belongs to it goes with it: profile, photos, likes, matches, messages (for both people), filters, saved searches, devices and Premium. The person's rate-limit counters are deleted in the same transaction.
4. **Sign-out:** the session cookies are cleared, and the welcome page says the account was deleted.

**Kept on purpose, with the reason shown on the deletion page:**

- **Reports:** evidence, until resolved and then for a year.
- **Suspensions:** so a suspended person can't simply start again with the same email.

**Retention, run by the daily job:**

- Resolved reports, and their copies of messages, are deleted 365 days after resolution. Open reports are kept until a moderator resolves them.
- **Orphaned photo files** are deleted. That means files under `photos/<id>/` that no record points to, once they're more than a day old (so an upload in progress is never touched), and files that previews wrote, after 14 days. Nothing else in the store is ever touched. This only runs in production, which is the only environment that sees the whole store.
- Each run is recorded in `job_runs`: start, finish, whether it worked, counts only, and the error's name if it failed (never its message). Moderators see the last two weeks on the moderation page. Records are kept for 90 days.

## Consequences

- **Deletion is permanent.** There's no grace period or undo. The confirmation step and the clear list of what's deleted are the safeguards.
- **The other person loses the chat too**, because messages belong to the pair. That's consistent with unmatching, and stops anyone keeping copies of a deleted person's messages. Reports keep their own copy where safety needs it.
- **Stripe** keeps its own payment records for its legal obligations. That's outside this app and is mentioned on the deletion page.
- **Preview database copies** of a deleted person disappear once the preview branches are deleted. That now happens automatically when a pull request closes ([ADR 0016](0016-database-access-and-migrations.md) update).
- **Still to do:** a data export ("download my data") would round out these rights. It's on the roadmap.
