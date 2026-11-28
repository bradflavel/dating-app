# 0018. Storing profiles: coarse location, a consent log and rules in the database

- **Status:** Accepted. Amended by [0031](0031-privacy-hardening-after-review.md) (location offset and change limit)
- **Date:** 2026-11-24

## Context

Phase 3c adds onboarding, which means storing a person's name, birthday, gender, interests, lifestyle answers, values and location for the first time. [ADR 0015](0015-sensitive-profile-data-and-filters.md) set out what I collect. This ADR covers how it's stored, because three of those fields carry real risk:

- **Location.** Dating apps have repeatedly leaked users' exact positions. Even when an app only shows "2 km away", an attacker can fake their own position, query from three points and **trilaterate** someone's home. Grindr, Tinder, Bumble and others have all had versions of this bug.
- **Religion and politics** are special-category data under GDPR. "Explicit consent" has to be provable later, not just a checkbox that once existed.
- **Age.** The app is 18+. A rule that only lives in a form can be bypassed by anyone calling the server action directly.

## Options considered

**Location**

1. Store exact coordinates and round distances only when displaying them. This is the common approach, and the one that keeps getting trilaterated, because the precise point still feeds every distance query.
2. Store a city or postcode only. Safe, but distance filters become crude, and it needs a geocoding service.
3. **Coarsen coordinates to about 1 km before they're stored**, and ask the browser for a low-accuracy fix in the first place.

**Consent**

1. A boolean on the profile. Simple, but it can't show when consent was given, to which policy wording, or that it was later withdrawn.
2. **An append-only consent log** (who, what, granted or withdrawn, policy version, when), with the current state read from the latest row.

**Where rules live**

1. Validate in the form only.
2. Validate on the server only.
3. **Validate on the server, and back the critical rules with database constraints**, so a bug in application code still can't store invalid or unconsented data.

## Decision

- **Location is rounded to 2 decimal places (about 1.1 km) on the server before it touches the database.** The browser is asked for a low-accuracy position (`enableHighAccuracy: false`), and the exact reading is never stored or logged. Points are PostGIS `geometry(point, 4326)` with a GiST index, ready for distance queries in Phase 4. When discovery is built, displayed distances will also be bucketed ("under 2 km", "5 km"), so rounding happens twice and an attacker can't recover a precise point by triangulating.
- **Consent is an append-only log** (`consents`), recording the policy version (`2026-11-24`). A new row is written only when someone changes their mind, so the log shows real decisions, not every save.
- **Without consent, religion and politics are forced to empty on the server**, even if a request sends values that bypassed validation. Withdrawing consent erases the stored answers in the same transaction that logs the withdrawal. "Show on my profile" can only be on while consent is.
- **Every input is validated on the server with zod.** The 18+ check, real-date check and name rules run there; the form gives early feedback but is never trusted.
- **The database enforces what must never be wrong:** enums for every option list, check constraints on personality (0–100), height (120–230 cm) and "interested in" (at least one), foreign keys to known interests only, and cascading deletes so removing an account removes its profile, interests and consent history.
- **Onboarding is four steps** (about, interests, lifestyle, location), each saved as it's completed, so people can stop and come back. The server decides which step someone is on, and won't let them skip ahead. Lifestyle and values are optional. Photos come next, in Phase 3d.

## Consequences

- Distance is accurate to roughly a kilometre. That's fine for a dating app, where nobody needs to know someone is 300 m away, and it's a deliberate trade for safety.
- Rounding alone doesn't stop trilateration. Phase 4 must keep the "bucket displayed distances" rule and rate-limit searches, and the Phase 7 security review should test for it explicitly.
- Deleting an account also deletes its consent history. That's the right default for a portfolio project. A production service might need to keep a minimal record of consent for a legal retention period, which would be its own decision.
- Bumping the consent policy version means asking people to re-consent. The data model supports it, but there's no UI for it yet.
- The interest catalogue has 139 entries across 10 categories, seeded by a migration. A long list means people are more likely to find something that genuinely describes them, and a search box on that step keeps it quick on a phone. New interests go in later migrations.
- Interests must never become a back door for special-category data. There are deliberately no interests for religious practice, political causes, health conditions or sexual orientation, because those would be stored without the consent the values fields require.
