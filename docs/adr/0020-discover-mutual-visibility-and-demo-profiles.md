# 0020. Discover: one mutual visibility rule, coarse distance, rate limits and demo profiles

- **Status:** Accepted. Amended by [0035](0035-load-test-findings.md) (index-friendly distance check, a search limit of 300 an hour, test crowd) and [0037](0037-preferences-and-search.md) (preferences and search are separate; gender always mutual)
- **Date:** 2026-11-24

## Context

[ADR 0012](0012-discovery-without-hidden-ranking.md) decided what Discover is: a list of everyone who fits your filters, in the order you choose, with mutual filters and no hidden score. Building it (Phase 4a) needed four more decisions:

1. **Where "who can see whom" lives.** The list, profile pages and photos all need the same answer, and if they ever disagreed, that would be a privacy bug.
2. **How much distance gives away.** Locations are stored rounded to ~1 km ([ADR 0018](0018-profile-data-location-and-consent.md)), but a search that shows exact distances, or lets the distance filter move 1 km at a time, can still be used to triangulate someone from a few faked positions.
3. **Scraping.** A search-first app makes it easy to page through everyone, so there needs to be a brake.
4. **Testing with nobody else on the app.** Discover can't be tried on a real deployment without other profiles, but real users must never see fake ones.

## Options considered

**Visibility:** separate checks in each place (simple, but they drift apart), or **one rule in one function**, with everything else calling it.

**Distance:** show exact distances (common, and the source of real-world trilateration bugs), or **show only coarse buckets and limit the filter to fixed steps**.

**Rate limiting:** a separate service such as Redis or Upstash (another account and secret to manage), or **a small fixed-window counter in Postgres**, which is atomic, shared by every server instance and fine at this scale.

**Test data:** seed scripts that write straight to the production database (I can't run those, and they'd need database credentials outside Vercel), a separate staging database (not available on the free plan, [ADR 0016](0016-database-access-and-migrations.md)), or **a tester-only page in the app that creates and removes clearly labelled demo profiles**.

## Decision

- **One visibility rule** (`mutuallyVisible` in `src/discovery/data.ts`). Two people see each other only if:
  - both have finished onboarding and have at least one photo
  - each person's gender is one the other wants to see
  - each person's age is inside the other's age range
  - they're within both people's maximum distance, using the smaller of the two
  - both have been active in the last 30 days, which is the one automatic rule, stated in the app
  - neither is a demo profile, unless the viewer is a tester

  The Discover list, profile pages (`getVisibleProfile`) and photo access (`src/photos/access.ts`) all use this rule. A test checks it's always symmetric: if I can see you, you can see me. Later phases extend it in the same place: matches in 4c, deeper filters in 4b, blocks in Phase 5.

- **Distance leaves the server only as a bucket:** "Under 2 km", "Under 5 km", "Under 10 km", then 5 km steps, then 25 km steps beyond 100 km. Sorting by "nearest" sorts by that same bucket, so the order can't reveal more than the label. The distance filter only takes fixed steps (2, 5, 10, 25, 50, 100 or 200 km), enforced by validation and by a database check constraint.
- **Rate limits in Postgres** (`app_rate_limits`, one atomic upsert per request): 120 Discover searches, 300 profile views and 60 filter changes per person per hour. Each is far above real use, but they stop someone paging through everyone or stepping their position around repeatedly. Phase 4c's like limits will reuse it.
- **Demo profiles for testers:**
  - `/demo` creates batches of 30 fake people around the tester's own location, and removes them all again. It's capped at 90.
  - Demo profiles are flagged `isDemo`, and the visibility rule hides them from anyone whose email isn't in `DEMO_TESTER_EMAILS`, a Vercel environment variable. With it unset, nobody sees them.
  - They have no login, and their photos are generated colour gradients, so nothing could be mistaken for a real person.
  - About one in five is generated deliberately not to fit the tester, so mutual filtering can be seen working.
  - To anyone who isn't a tester, `/demo` and demo profile pages are a 404.
- **Sort is the viewer's choice**: most in common (default), nearest, newest or recently active. "Most in common" means shared interests for now; 4b adds lifestyle and values. There is still no score anywhere.

## Consequences

- Visibility is easy to reason about and test, because there's one function to read. Every new rule has to go into it rather than into a page.
- The visibility query computes distances with PostGIS geography casts, which don't use the existing geometry index. That's fine at this scale. Phase 7's load test with seeded data will decide whether it needs a geography index or a bounding-box pre-filter.
- Demo profiles live in the production database. They're isolated by the flag, capped, and removable in one action, and a test checks that non-testers never see them. They also mean real profile counts need to exclude `isDemo`, which matters for analytics later.
- Pages that stream (most signed-in pages) show Next's "not found" page with a 200 status and `noindex`, because the status is sent before the access check runs. Nothing private is in the response: the check runs on the server before any of the person's details are rendered.
- The filters screen only has "Show me", age and distance for now. Interests, personality, lifestyle and values filters, each with a dealbreaker switch ([ADR 0015](0015-sensitive-profile-data-and-filters.md)), come in Phase 4b.
