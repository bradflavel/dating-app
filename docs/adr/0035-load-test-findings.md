# 0035. Load test findings: JIT off, an index-friendly Discover, no wasted renders, and a test crowd

- **Status:** Accepted
- **Date:** 2026-11-29

## Context

Phase 7e was a load test with realistic data. Two earlier decisions were waiting on it:

- whether Discover's visibility query needs the location index ([ADR 0020](0020-discover-mutual-visibility-and-demo-profiles.md))
- whether the photo route needs its own rate limit ([security review](../security/review-2026-11.md))

I seeded a local database with 20,000 fake people and had up to 50 virtual people browse at once: Discover, photos, profiles, Likes, Chats and a chat. The method and every number are in [the load test report](../performance/load-test-2026-11.md).

The first run was bad. With only 5 people browsing, Discover took 6 seconds. With 20, it took 12.5. Two causes showed up in the query plans:

1. **JIT compilation.** The Discover query itself took about 65 ms. But it looks expensive to the Postgres planner (many filters, and row estimates it can't make well). That triggered just-in-time compilation with full optimisation, which added about 1.5 seconds to every run.
2. **No index for distance.** Each Discover query checked all 18,000 candidates' distances one by one. A person's place depends on travel mode and Premium, so the distance check couldn't use the existing location index.

Trying the crowd on a preview then found two more problems:

3. **Every signed-in page rendered twice.** With partial prefetching, Next.js renders a page a second time after each response, to cache a runtime prefetch for later navigations. Database calls in that second render ran to completion and their results were thrown away. So every page did its database work twice, and anything counted during rendering was counted twice.
4. **Normal browsing hit the Discover limit.** It allowed 120 loads an hour ([ADR 0020](0020-discover-mutual-visibility-and-demo-profiles.md)). Every render counted: the refresh after each like or pass, view changes, and (because of 3) everything twice. I ran out in under an hour of ordinary testing.

## Options considered

**For JIT:**

1. Raise the planner's JIT cost thresholds. That leaves a setting that could still misfire on other queries.
2. Turn JIT off for the app's database. This app only runs short queries, where JIT doesn't pay off. PostgreSQL 19 turns it off by default for this reason.

**For distance:**

1. Leave it. It's about 60 ms at 20,000 people, but it grows with every profile, and it's most of the database's work under load.
2. Index the exact rule. Not possible, because each person's place and distance depend on the other person.
3. Add a first pass that indexes can answer. Wherever a candidate is, home or travel city, they must be within the viewer's own distance. That's implied by the exact rule, so adding it can't change who's visible. Geography indexes on home and travel locations can answer it.

## Decision

- **JIT off**, set on the database by migration `0020_disable_jit.sql`, so it's the same in production, previews, CI and locally. Neon's documentation doesn't say what its default is, so I don't rely on it.
- **The first-pass distance check** in the visibility rule (`src/discovery/data.ts`), with two geography indexes (`0021_geography_indexes.sql`). The exact rule runs unchanged after it.
- **`await connection()` at the start of the session lookup** (`src/auth/session.ts`). Every signed-in page begins with it, and code after `connection()` never runs in prerenders or prefetches, so the second render now stops there. Signed-in pages aren't worth prefetching ahead of time anyway, because their content is personal and must be fresh.
- **The Discover limit counts real visits only, and is 300 an hour** (`src/discovery/search-limit.ts`). The refresh after a server action no longer counts, because likes, passes and filter changes have their own limits. 300 visits of 20 people each still brakes scraping.
- **A timing line for each Discover load** in the logs: milliseconds and the number of people, nothing about who's looking. Vercel's log API on this plan doesn't give request durations, and this gives real timings from Neon.
- **No photo route rate limit.** Photos were the cheapest request in the test, about 60 ms at the median, and they follow Discover's visibility rule. A limit would cost a database write per image for no measured benefit.
- **A test crowd on previews.** Testers get buttons on the demo page that add up to 20,000 crowd people, 5,000 at a time, around their location (`src/demo/crowd.ts`). That lets me try the app at a realistic size on my phone.
  - Crowd people are demo profiles, so only testers see them, and nobody can sign in as one.
  - Their photos come from 24 shared generated images.
  - The buttons refuse to run in production. A preview's database branch is deleted when its pull request closes, so the crowd goes with it.

## Consequences

**After all three fixes** (same machine, same data):

| Measure                            | First run    | After all fixes      |
| ---------------------------------- | ------------ | -------------------- |
| One Discover page                  | about 3 s    | about 0.13 s         |
| Discover list query                | 1.6 s        | 34 ms                |
| Throughput                         | 8 requests/s | about 110 requests/s |
| Discover with 5 browsing (median)  | 6 s          | 0.18 s               |
| Discover with 20 browsing (median) | 12.5 s       | 0.59 s               |
| Database CPU per request           |              | about 11 ms          |

**What limits it now:**

- **Locally, my single Node.js process.** It sat at 100% of one core while Postgres used about 1.2 cores. Vercel runs more function instances as traffic grows, so that limit doesn't carry over.
- **On Vercel, the database.** Each request uses about 11 ms of database CPU on average, half what it was before the render fix. Neon's free compute is small, so the database is what to watch as real use grows.

**Ongoing:**

- Discover still compares each nearby candidate one by one. A viewer with a 200 km range in a dense area checks more people than one with 10 km. That's fine at this size, and the load test can be re-run (`scripts/load-test`) whenever the data grows.
- A signed-in page can't be runtime-prefetched. If one ever should be, its data needs `"use cache: private"` rather than an uncached lookup.
- Any future query that genuinely benefits from JIT would need it turned on for that session. I don't expect one in this app.
