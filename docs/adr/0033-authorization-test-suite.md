# 0033. One authorization rulebook, tested by behaviour and by structure

- **Status:** Accepted
- **Date:** 2026-11-28

## Context

Every "who can see or do this?" rule is enforced on the server, mostly through one visibility rule ([ADR 0020](0020-discover-mutual-visibility-and-demo-profiles.md)). The [security review](../security/review-2026-11.md) found no broken access control. But the tests for these rules were spread across feature test files, each written when its feature was built. There was no single place showing that every kind of person is handled for every capability.

There was also nothing to stop a future server action, route or page from simply forgetting to check who's asking. In Next.js that mistake is easy to make: every export from a `"use server"` file becomes a public endpoint.

## Options considered

1. **Keep the per-feature tests.** They already pass, but gaps between features are invisible.
2. **End-to-end tests through the browser for each rule.** Realistic, but slow and brittle, and they can't easily set up blocks, suspensions or former matches.
3. **A rulebook plus two kinds of test:**
   - a behaviour matrix that runs the real data-layer functions against a real database, for every kind of person
   - structural checks that read the source and fail when an action, route or page doesn't identify who's asking

## Decision

Option 3.

- **The rulebook:** [docs/security/authorization.md](../security/authorization.md) lists every rule, where it's enforced and which test proves it.
- **The behaviour matrix:** `src/test/authorization.integration.test.ts` runs against a real database. Alex, the viewer, is checked against ten kinds of person: themself, someone visible, someone outside their filters, a match, a former match, someone they blocked, someone who blocked them, a suspended match, a demo profile, and someone mid-onboarding. That covers six capabilities each, plus the Premium, moderator and tester rules.
- **The structural checks:** `src/test/authorization-static.test.ts` checks that:
  - every exported server action calls `requireUser`, `requireModerator` or `requireTester`, directly or through a helper in the same file
  - `"use server"` files export only functions
  - every route handler is listed with its access rule, and its source contains the matching check
  - every page outside a short public list checks sign-in

  A test of the checker itself makes sure it really fails a function that doesn't identify the user.

## Consequences

- **New code fails CI until it's checked.** A new action, route or page fails until it identifies the user or is deliberately added to the public lists.
- **Changes to a rule are visible.** A changed rule shows up as a changed row in the matrix, so it gets reviewed rather than drifting.
- **The structural checks are deliberately simple.** They look for calls in the source, so they can be satisfied by a call that doesn't actually guard anything. They catch omissions, not mistakes in logic; the behaviour matrix catches those.
- **The suite was shown to catch a regression:** removing the block check from the visibility rule made the seven blocked-person checks fail.
