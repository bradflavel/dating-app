# 0034. Content Security Policy: this site only, reported before enforced

- **Status:** Accepted
- **Date:** 2026-11-29

## Context

Since Phase 1, the only Content Security Policy has been `frame-ancestors 'none'; base-uri 'self'; object-src 'none'` ([ADR 0010](0010-security-baseline.md)). I deferred a policy for scripts and connections until I knew every third-party origin the app would use. Defence against cross-site scripting (XSS) has relied on React escaping everything it renders, and on never using `dangerouslySetInnerHTML` with user content.

All the origins are now known:

- **Ably** for real-time signals, over HTTPS and WebSockets ([ADR 0026](0026-realtime-signals-and-push-notifications.md))
- **Stripe Checkout and the billing portal**, which are full-page redirects, not embedded ([ADR 0028](0028-premium-payments-and-entitlements.md))
- **Google sign-in**, also a redirect
- **Photos**, which are always served by this site's own `/photos` route, never directly from Vercel Blob ([ADR 0019](0019-private-photos-processed-on-the-server.md))

The strongest policy marks trusted inline scripts with a nonce, a random value per response. Next.js adds it to its scripts when the request carries a policy with a nonce. But almost every page here uses partial prerendering: a static shell built ahead of time, with the personal parts rendered per request. The Next.js guide states that partial prerendering is incompatible with nonces.

I tried to work around this first. I used a nonce for the per-request parts, allowed this site's script files, and allowed the one fixed inline script in the shell by its hash. That gave no violations on 25 pages locally. On a Vercel preview, though, none of the page's inline scripts had a nonce, not even the per-request ones. On Vercel the per-request part is rendered by a separate "resume" call, and the request headers the proxy adds never reach it. Enforced, that policy would have blocked every page.

## Options considered

1. **Nonces, with partial prerendering turned off for the whole app.** This is the strongest policy. But it means giving up the architecture every page is built on, so every page would wait for the server before showing anything.
2. **Nonces where they arrive, plus a hash for the shell.** This is what I tried. It doesn't work on Vercel, as described above.
3. **Hashes for every inline script.** Next.js streams each page's data as inline scripts that differ on every request, so they can't be hashed ahead of time.
4. **This site only: scripts from this site or inline, and nothing from or to any other host except Ably.** This works with partial prerendering and with Vercel's cache. The policy is a static header, so it applies to prebuilt pages too.

## Decision

Option 4, rolled out in two steps: report-only first, then enforced.

**The policy** (`src/config/csp.ts`), sent on every response through `next.config.ts`:

| Directive         | Allows                                                                                                   | Why                                                                                                                                                              |
| ----------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `script-src`      | `'self'`, `'unsafe-inline'`                                                                              | No script file from another host can load. Inline scripts are needed for Next.js's streamed page data. `'unsafe-eval'` is added only in local development.       |
| `connect-src`     | `'self'`, Ably's four host patterns                                                                      | Scripts can't send data anywhere else with `fetch`, `XMLHttpRequest`, WebSockets or beacons.                                                                     |
| `img-src`         | `'self'`, `blob:`, `data:`                                                                               | Photos come through `/photos`. `blob:` and `data:` are for upload previews. Blocking other hosts also stops data leaking out in an image address.                |
| `font-src`        | `'self'`                                                                                                 | Fonts are bundled by `next/font`.                                                                                                                                |
| `style-src`       | `'self'`, `'unsafe-inline'`                                                                              | Next.js injects some styles inline, and React sets `style` attributes for animations. CSS can't run code, and it can't load anything from elsewhere (see above). |
| `form-action`     | `'self'`                                                                                                 | Forms can't post to another site. Stripe and Google are reached by server redirects, which this doesn't affect.                                                  |
| `frame-src`       | `'none'`                                                                                                 | Nothing is embedded.                                                                                                                                             |
| `frame-ancestors` | `'none'`                                                                                                 | Nobody can frame the app (clickjacking), as before.                                                                                                              |
| Also              | `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `worker-src 'self'`, `manifest-src 'self'` |                                                                                                                                                                  |

**Report-only first.** The first release sends this as `Content-Security-Policy-Report-Only`, and the short Phase 1 policy stays enforced. Browsers report what the new policy would block, but block nothing. Real phones, browser extensions and paths I haven't clicked may do things my local runs don't. Once production has reported for about a day, changing `CSP_MODE` in `src/config/security-headers.ts` to `"enforce"` makes the full policy the enforced one.

**Where reports go.** Browsers post violations to `/api/csp-report`:

- **Public**, because browsers post without signing in. Bodies over 64 KB are refused, and at most 20 reports are read from each.
- **Counts only.** Each report is reduced to its directive, what was blocked (only the origin, or a keyword like `inline`), and the page path with ids replaced by `:id`. No IP address, user, cookie or script sample is stored.
- **Capped.** At most 500 different kinds of violation are kept. After that, only existing kinds are counted.
- **Kept for 30 days** after the last time each was seen. The daily job deletes older ones.
- **Shown to moderators** on the moderation page, under "Security policy reports".

**`report-uri`, not `report-to`.** The newer `report-to` sends reports through the browser's Reporting API. When both are set, Chrome uses only `report-to`, which batches reports. In my testing those batches were never delivered. `report-uri` is deprecated but delivered at once by Chrome, Safari and Firefox, so I use only that.

## Consequences

- **What it stops:** once enforced, an injected script can't load more code from another host or send data out through requests, images, fonts or forms. Framing, plugins and `<base>` hijacking stay blocked.
- **What it doesn't stop:** an injected inline script or event handler would still run. It could act as the signed-in person on this site, or leak data by navigating the page to another address. React's escaping remains the main defence against that, and the rule against `dangerouslySetInnerHTML` with user content stays.
- **Nobody can put a script file on this site.** Uploads are re-encoded as images and served from `/photos` with an image content type and `nosniff`, so `'self'` for scripts doesn't open a way in.
- **Anyone can post fake reports.** They can only add noise to the moderation list, which is capped. They can't change the policy.
- **Adding a third-party service** now means adding its origin to `src/config/csp.ts`. A forgotten origin shows up as a report before the policy blocks anything.
- **Revisit nonces** if Next.js and Vercel start passing a nonce to the per-request part of prerendered pages. The rest of this policy would stay the same.

## Update, 2026-11-29: enforced

The policy ran report-only in production for about 12 hours, including a pass through every part of the app on my phone: Discover in all three views, profiles and photos, likes, Likes, chat (Ably), Filters and Preferences, profile and photo edits, Premium and Stripe Checkout, and the Home Screen app. No violations were reported, so `CSP_MODE` is now `"enforce"`. Browsers still report anything it blocks, and the moderation page still lists them.
