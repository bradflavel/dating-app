# 0034. Content Security Policy: a nonce, this site's scripts and one React hash, reported before enforced

- **Status:** Accepted
- **Date:** 2026-11-29

## Context

Since Phase 1, the only Content Security Policy has been `frame-ancestors 'none'; base-uri 'self'; object-src 'none'` ([ADR 0010](0010-security-baseline.md)). I deferred a policy for scripts until I knew every third-party origin the app would use. Defence against cross-site scripting (XSS) has relied on React escaping everything it renders and on never using `dangerouslySetInnerHTML` with user content. That works, but a single mistake (a new component, a library, a Markdown renderer later on) would let an injected script read messages, locations and photos as the signed-in person.

All the origins are now known:

- **Ably** for real-time signals, over HTTPS and WebSockets ([ADR 0026](0026-realtime-signals-and-push-notifications.md))
- **Stripe Checkout and the billing portal**, which are full-page redirects, not embedded ([ADR 0028](0028-premium-payments-and-entitlements.md))
- **Google sign-in**, also a redirect
- **Photos**, which are always served by this site's own `/photos` route, never directly from Vercel Blob ([ADR 0019](0019-private-photos-processed-on-the-server.md))

The complication is how Next.js builds pages. Almost every page uses partial prerendering: a static shell is built ahead of time, and the personal parts stream in per request. A nonce (a random value per response that marks the scripts the server trusts) only exists per request. So the prebuilt shell's scripts can't carry one.

When I measured a strict nonce policy (`'nonce-…' 'strict-dynamic'`) on 15 pages, every page had about 10 violations. They were the shell's script files and one small inline script React writes into every shell: `requestAnimationFrame(function(){$RT=performance.now()});`.

## Options considered

1. **A strict nonce policy with `'strict-dynamic'`, rendering every page per request.** This is the textbook policy. But it means giving up partial prerendering for the whole app, so every page waits for the server before showing anything.
2. **Hashes only, no nonce.** Allow each inline script by its hash. Next.js's per-request inline scripts carry page data and change every time, so they can't be hashed.
3. **`'unsafe-inline'` for scripts.** This would stop nothing that matters, because an injected inline script is exactly the attack.
4. **A nonce, plus this site's own script files, plus the one fixed React script by its hash.** The streamed, per-request parts carry the nonce. The shell's script files are allowed because they come from this site. React's timing script never changes, so its hash is allowed. Partial prerendering keeps working.

## Decision

Option 4, rolled out in two steps: report-only first, then enforced.

**The policy** (`src/config/csp.ts`), set by `src/proxy.ts` with a fresh nonce for each page request:

| Directive         | Allows                                                                                                   | Why                                                                                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `script-src`      | `'self'`, the nonce, React's timing script                                                               | No inline script runs unless the server marked it. No `'unsafe-eval'` except in local development, where React's error overlay needs it.                       |
| `style-src`       | `'self'`, `'unsafe-inline'`                                                                              | Next.js injects its error-screen styles without a nonce, and React sets `style` attributes for animations. CSS can't run code.                                 |
| `img-src`         | `'self'`, `blob:`, `data:`                                                                               | Photos come through `/photos`. `blob:` and `data:` are for upload previews. Blocking other hosts also stops CSS from leaking data by loading an outside image. |
| `font-src`        | `'self'`                                                                                                 | Fonts are bundled by `next/font`.                                                                                                                              |
| `connect-src`     | `'self'`, Ably's four host patterns                                                                      | The page can't send data anywhere else, even if a script gets in.                                                                                              |
| `form-action`     | `'self'`                                                                                                 | Forms can't post to another site. Stripe and Google are reached by server redirects, which this doesn't affect.                                                |
| `frame-src`       | `'none'`                                                                                                 | Nothing is embedded.                                                                                                                                           |
| `frame-ancestors` | `'none'`                                                                                                 | Nobody can frame the app (clickjacking), as before.                                                                                                            |
| Also              | `object-src 'none'`, `base-uri 'self'`, `worker-src 'self'`, `manifest-src 'self'`, `default-src 'self'` |                                                                                                                                                                |

Two pages that were fully prebuilt, `/how-matching-works` and the 404 page, are now rendered per request so their scripts get the nonce. Both are small. A test checks that React's timing script still exists, character for character, in the installed React. If an upgrade changes it, the test fails before the policy silently starts blocking it.

**Report-only first.** The first release sends the policy as `Content-Security-Policy-Report-Only`. Browsers report what they would have blocked, but block nothing. Measuring 25 pages locally found no violations, but production has real phones, browser extensions and paths I haven't clicked. Once production has reported for about a day, a one-line change in `src/proxy.ts` switches it to enforcing.

**Where reports go.** Browsers post violations to `/api/csp-report`:

- **Public**, because browsers post without signing in. Bodies over 64 KB are refused, and at most 20 reports are read from each.
- **Counts only.** Each report is reduced to its directive, what was blocked (only the origin, or a keyword like `inline`), and the page path with ids replaced by `:id`. No IP address, user, cookie or script sample is stored.
- **Capped.** At most 500 different kinds of violation are kept. After that, only existing kinds are counted.
- **Kept for 30 days** after the last time each was seen. The daily job deletes older ones.
- **Shown to moderators** on the moderation page, under "Security policy reports".

**`report-uri`, not `report-to`.** The newer `report-to` sends reports through the browser's Reporting API. When both are set, Chrome uses only `report-to`, which batches reports. In my testing those batches were never delivered. `report-uri` is deprecated but delivered at once by Chrome, Safari and Firefox, so I use only that.

The earlier header from `next.config.ts` (`frame-ancestors`, `base-uri`, `object-src`) stays. It's the only policy on API routes and static files, and where both are sent, a browser applies both.

## Consequences

- Once enforced, a script injected into a page through an XSS bug won't run, and even a script that got in couldn't send data to another site.
- The policy is weaker than the textbook one in one way: any script file served by this site is trusted. That's acceptable because nobody can put a file on this site. Uploads are re-encoded as images and served from `/photos` with an image content type and `nosniff`.
- `style-src 'unsafe-inline'` means injected CSS could change how a page looks. It can't run code, and the usual way CSS leaks data (loading an image or font from another site) is blocked.
- Anyone can post fake reports. They can only add noise to the moderation list, which is capped. They can't change the policy.
- Adding a third-party service now means adding its origin to `src/config/csp.ts`, and the tests show exactly what's allowed. A forgotten origin shows up as a report before the policy blocks anything.
- Next.js and React upgrades need a check that no new nonce-less inline script appears. The hash test catches a changed timing script, and the reports catch anything else.
