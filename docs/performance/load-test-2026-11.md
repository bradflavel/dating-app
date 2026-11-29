# Load test, November 2026 (Phase 7e)

- **Date:** 2026-11-29
- **Decisions:** [ADR 0035](../adr/0035-load-test-findings.md)

## Set-up

**Data.** A local copy of the database with 20,000 fake people, made by `scripts/load-test/seed.mts`:

- **People:** ages 18 to 57, mostly in their twenties and thirties, with an average of 32. About 47% women, 47% men and 6% non-binary.
- **Location:** 68% within 25 km of a central point, the rest up to 150 km away.
- **Profiles:** a realistic mix of filters, lifestyle answers, 3 to 8 interests and 1 to 3 photos each.
- **Activity:** 172,000 likes, 6,000 matches with 33,000 chat messages, and 8% inactive for over 30 days.

The database was 122 MB.

**Load.** `scripts/load-test/run.mts`. Each virtual person repeats the same loop with no pauses:

1. open Discover
2. load up to 8 photos from it
3. open 2 profiles
4. open Likes, then Chats, then one chat

Each loop signs in as a different one of 400 crowd members, so per-person rate limits apply as they would for real people. Every level ran for 30 seconds.

**Machine.** 4 cores, PostgreSQL 16 with PostGIS, and the production build running as one `next start` process.

**What the numbers mean.** A virtual person here never pauses, so one of them is far busier than a real person. The absolute numbers are for this machine. What carries over to production is how they compare before and after a fix, and where the time goes.

## Results

All times are in milliseconds: the median (p50) and the slowest 5% (p95). No run had any errors.

### First run

With JIT on and no distance index:

| People browsing | Requests/s | Discover p50 / p95 | Profile p50 | Photo p50 |
| --------------- | ---------: | -----------------: | ----------: | --------: |
| 5               |        8.2 |      5,982 / 7,578 |         127 |       127 |
| 20              |        8.0 |    12,514 / 17,269 |       9,791 |       111 |

The query plans showed Discover's query taking about 65 ms, plus about 1,527 ms of JIT compilation every time. The two count queries on the page did the same.

### With JIT off

| People browsing | Requests/s | Discover p50 / p95 | Profile p50 | Photo p50 |
| --------------- | ---------: | -----------------: | ----------: | --------: |
| 5               |       60.8 |          370 / 739 |         113 |        67 |
| 20              |       68.8 |      1,163 / 1,545 |         489 |        68 |

### Also with the distance pre-filter and geography indexes

| People browsing | Requests/s | Discover p50 / p95 | Profile p50 / p95 | Likes p50 | Chats p50 | Chat p50 | Photo p50 / p95 |
| --------------- | ---------: | -----------------: | ----------------: | --------: | --------: | -------: | --------------: |
| 5               |       77.9 |          227 / 351 |         104 / 178 |       144 |        91 |      120 |        61 / 121 |
| 20              |       81.9 |        909 / 1,143 |         410 / 577 |       475 |       472 |      559 |        76 / 362 |
| 50              |       79.8 |      2,021 / 2,802 |     1,177 / 1,554 |     1,250 |     1,211 |    1,354 |     104 / 2,271 |

**One Discover page on its own:**

| Stage            | Time        |
| ---------------- | ----------- |
| First run        | about 3.0 s |
| JIT off          | 0.23 s      |
| Pre-filter added | 0.13 s      |

The list query went from 1,592 ms to 81 ms to 34 ms.

### Also without the duplicate render

Trying the crowd on a preview showed every signed-in page rendering twice: once for the response, and once more for partial prefetching, whose database work was thrown away. With `await connection()` before the session lookup, the second render stops there:

| People browsing | Requests/s | Discover p50 / p95 | Profile p50 / p95 | Likes p50 | Chats p50 | Chat p50 | Photo p50 / p95 |
| --------------- | ---------: | -----------------: | ----------------: | --------: | --------: | -------: | --------------: |
| 5               |      102.9 |          179 / 273 |          75 / 134 |       111 |        64 |       75 |         51 / 99 |
| 20              |      112.6 |          586 / 800 |         326 / 557 |       323 |       302 |      333 |       103 / 302 |
| 50              |      111.0 |        841 / 2,274 |       402 / 2,204 |       344 |       363 |      319 |     118 / 1,811 |

## Where the time goes now

Throughput stays at about 110 requests/s from 5 to 50 people, and latency grows with concurrency, so something is at capacity:

- **The Node.js process.** During the 20-person run it used 100% of one core.
- **Postgres.** It used about 1.2 cores across its connections, which is about 11 ms of database CPU per request. Before the duplicate-render fix, it was 1.6 cores at 80 requests/s, about 20 ms per request.

On Vercel, more function instances start as traffic grows, so the Node.js limit doesn't apply. The database is shared by every instance, so its CPU per request is the number to watch. The biggest share is Discover's three visibility queries: the list, the total, and the "Likes you" count.

## Decisions

See [ADR 0035](../adr/0035-load-test-findings.md):

- JIT turned off for the database
- an index-friendly first pass in the visibility rule
- `connection()` before the session lookup, so pages render once
- the Discover limit counts real visits only, at 300 an hour
- a timing line in the logs for each Discover load
- no separate rate limit on photos
- a crowd of up to 20,000 people that testers can add on previews

## Re-running it

Against a local database only. The scripts refuse anything else.

```bash
DATABASE_URL=postgres://...@localhost/db PHOTO_STORAGE_DIR=./photo-files \
  node scripts/load-test/seed.mts --near you@example.com
```

```bash
DATABASE_URL=postgres://...@localhost/db BETTER_AUTH_SECRET=... \
  node scripts/load-test/seed.mts --sign-in 400 --cookies cookies.json
```

```bash
node scripts/load-test/run.mts --base http://localhost:3000 --cookies cookies.json \
  --concurrency 5,20,50 --seconds 30
```
