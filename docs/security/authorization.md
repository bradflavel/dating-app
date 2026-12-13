# Authorization rules

Every "who can see or do this?" rule in the app: where it's enforced, and the test that proves it. All of them are enforced on the server, in the data layer. Hiding a button is never the protection ([ADR 0010](../adr/0010-security-baseline.md)).

Two test files cover this page:

- **`src/test/authorization.integration.test.ts`** checks each rule's behaviour against every kind of person, using a real Postgres database.
- **`src/test/authorization-static.test.ts`** checks the code's structure: every server action identifies who's asking, every route has a known access rule, and every page checks sign-in unless it's listed as public. A new action, route or page that skips this fails CI.

## Who's asking

| Rule                                                                                                                                                                                                            | Enforced in                                                                                                  | Tested by                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Every server action takes the user from the session, never from its arguments                                                                                                                                   | `requireUser` (`src/auth/session.ts`), called at the top of each action or through a helper in the same file | static: "checks who's asking first", one row per action |
| A `"use server"` file exports only functions (each export is a public endpoint)                                                                                                                                 | Next.js, plus the static check                                                                               | static: "exports only async functions and types"        |
| `proxy.ts` is a convenience only, never the security check                                                                                                                                                      | Every page, action and route checks again                                                                    | static: "pages … check who's signed in"                 |
| Each route handler has one stated access rule                                                                                                                                                                   | Listed in the static test's `ROUTES` with the code it must contain                                           | static: "route handlers"                                |
| A new account is created only for an email in `SIGNUP_ALLOWED_EMAILS`, matched case-insensitively; an empty list means nobody. Existing accounts sign in as normal ([ADR 0041](../adr/0041-closed-sign-ups.md)) | Better Auth `user.create.before` hook (`src/auth/server.ts`), with `signupAllowed` (`src/auth/signups.ts`)   | `signups.test.ts`; auth integration: "closed sign-ups"  |

## Seeing and reaching people

**The visibility rule** (`inSearch` / `canSee` in `src/discovery/data.ts`, [ADR 0037](../adr/0037-preferences-and-search.md)). The viewer finds someone only if all of these are true:

- they fit the viewer's search (genders, age range, distance), which starts as the viewer's preferences
- each is open to the other's gender, always, whatever the search says. Any combination of Women, Men and Non-binary people works this way, and gender details are never used ([ADR 0038](../adr/0038-gender-options.md))
- the viewer fits their age and distance preferences, unless the viewer unticked "only show people whose preferences I fit"
- each person's lifestyle dealbreakers are met by the other
- both finished onboarding and have a photo, and they've been active in the last month
- neither has blocked the other
- neither is suspended
- demo profiles only appear to testers

Changing a search never changes who finds you; only your preferences do.

Matches keep seeing each other, but never across a block or a suspension ([ADR 0020](../adr/0020-discover-mutual-visibility-and-demo-profiles.md), [ADR 0024](../adr/0024-blocking-reporting-and-moderation.md)).

Alex is the viewer in the integration test. What Alex can do with each kind of person:

| Alex and…                              | See profile | See photos | Like or pass | Message | Open chat | Block or report |
| -------------------------------------- | ----------- | ---------- | ------------ | ------- | --------- | --------------- |
| themself                               | preview     | ✓          | –            | –       | –         | –               |
| someone visible                        | ✓           | ✓          | ✓            | –       | –         | ✓               |
| someone outside their filters          | –           | –          | –            | –       | –         | –               |
| a match                                | ✓           | ✓          | ✓            | ✓       | ✓         | ✓               |
| a former match they talked to          | –           | –          | –            | –       | –         | ✓               |
| someone Alex blocked                   | –           | –          | –            | –       | –         | ✓               |
| someone who blocked Alex               | –           | –          | –            | –       | –         | –               |
| a suspended match                      | –           | –          | –            | –       | –         | ✓               |
| a demo profile (Alex isn't a tester)   | –           | –          | –            | –       | –         | –               |
| someone who hasn't finished onboarding | –           | –          | –            | –       | –         | –               |

**Where each column is enforced:**

| Column          | Enforced in                                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| See profile     | `canSeeProfile` / `getVisibleProfile`. Only `getVisibleProfile` loads your own, for "Preview my profile"                            |
| See photos      | `canViewPhotos` (`src/photos/access.ts`), via `getPhotoFile` in the photo route                                                     |
| Like or pass    | `canDecideOn`, checked by `likePerson`, `passPerson` and `undoPass`: Discover's rule, or a liker with Premium                       |
| Message         | `sendMessage`: can see them, then re-checks the match under a lock                                                                  |
| Open chat       | `openConversation`: match plus visibility                                                                                           |
| Block or report | `canActOn` (`src/safety/data.ts`): visible, talked to, or already blocked by you, so a harasser can't escape a report by unmatching |

**Related rules, tested elsewhere:**

- Contact details are only read for their owner, and shared only as the sender's own saved value, in a chat where each person has sent 3 messages (demo people excepted) ([ADR 0040](../adr/0040-contact-sharing.md)). Tested in `contacts/data.integration.test.ts`.
- A report can point to one message, but only one the reported person sent you. `theirMessage` checks the sender and the pair on the server, so a report can't quote your own messages or someone else's chat. Tested in `safety/data.integration.test.ts`: "reports one message from the chat, and only one the other person sent".
- Hidden religion and politics are never matched ([ADR 0031](../adr/0031-privacy-hardening-after-review.md)). Tested in `filters.integration.test.ts`.
- Closing a chat politely and "I'm busy" refuse suspended matches. Tested in `notify.integration.test.ts`.

## Premium

Every Premium check is in the data layer, next to the feature's other rules ([ADR 0028](../adr/0028-premium-payments-and-entitlements.md)).

| Rule                                                                                                                                                          | Enforced in                                                     | Tested by                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Premium comes only from Stripe's own record, never the browser                                                                                                | `src/premium/sync.ts`                                           | `premium.integration.test.ts`                                            |
| One person's Checkout session can't be claimed by another                                                                                                     | `syncCheckout`                                                  | `premium.integration.test.ts`                                            |
| A preview's subscription never grants Premium in production                                                                                                   | environment tags in `sync.ts`                                   | `premium.integration.test.ts`                                            |
| "Likes you": everyone gets the count, only Premium gets the list                                                                                              | `likesYou` (`src/likes/data.ts`)                                | authorization: "free people get the count…"                              |
| With Premium, everyone who liked you can be seen, opened and liked back, whatever either person's filters; blocks, suspensions and inactivity still hide them | `premiumLiker` in the visibility rule (`src/discovery/data.ts`) | authorization: "Premium sees and can like back everyone who liked them…" |
| Undo a pass, travel mode and saved searches need Premium                                                                                                      | `undoPass`, `startTravel`, `saveCurrentSearch`                  | authorization: "undo, travel and saved searches refuse free people"      |
| Only Premium skips the daily like limit (the per-minute limit applies to everyone)                                                                            | `likePerson`                                                    | authorization: "only Premium skips the daily like limit"                 |
| Travel switches off when Premium ends                                                                                                                         | the visibility rule                                             | `extras.integration.test.ts`                                             |

## Staff and testers

| Rule                                                                                              | Enforced in                                                           | Tested by                                                                 |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Moderators are exactly `MODERATOR_EMAILS`, matched case-insensitively; an empty list means nobody | `isModerator`, `requireModerator` on every moderation page and action | authorization: "moderators are only the listed emails…" and static checks |
| Moderators see a reported person's photos only while a report is open or recently resolved        | `canViewPhotos` + `hasBeenReported`                                   | authorization: "see a reported person's photos while the report is open…" |
| Suspending acts on the person named in the report, never an id from the form                      | `suspendReported`                                                     | covered by the moderation action code; noted in the review                |
| Demo profiles and demo tools are only for `DEMO_TESTER_EMAILS`                                    | the visibility rule, `requireTester`                                  | authorization: "demo profiles…" and static checks                         |
| The load-test crowd can only be added or removed on previews and locally, never in production     | `crowdAllowed` in `growCrowd` and `clearCrowd` (`src/demo/seed.ts`)   | `crowd.integration.test.ts`                                               |

## Services and machines

| Rule                                                                       | Enforced in                                  | Tested by                                              |
| -------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------ |
| A real-time token can only subscribe to the person's own channel           | `tokenRequestFor` (`src/realtime/server.ts`) | `notify.integration.test.ts`                           |
| The daily job needs `CRON_SECRET`, compared in constant time               | `/api/cron/daily`                            | `closure.integration.test.ts` and the static check     |
| Stripe webhooks are verified by signature before anything else             | `/api/stripe/webhook`                        | `premium.integration.test.ts` and the static check     |
| Push endpoints must be known push services (no SSRF)                       | `src/push/endpoints.ts`                      | `notify.integration.test.ts`                           |
| Deleting an account never cancels another environment's subscription       | `deleteAccount`                              | `account.integration.test.ts`                          |
| Anyone can post policy reports, but only counts are stored, with size caps | `/api/csp-report`                            | `csp-reports.integration.test.ts` and the static check |
| Only moderators see policy reports                                         | `requireModerator` on the moderation page    | static checks                                          |

## Proving the tests catch regressions

When I added this suite, I broke one rule on purpose: I removed the block check from the visibility rule. Seven checks failed, which were exactly the rows for "someone Alex blocked" and "someone who blocked Alex". The rule was then restored.
