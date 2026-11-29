/**
 * The Content Security Policy (ADR 0034). Built per request with a fresh nonce: the
 * browser only runs scripts Next.js marked with it, so a script injected into a page
 * can't run, and the page can only talk to the hosts listed here.
 *
 * - Scripts: files from this site, and inline scripts only with the nonce or, for one
 *   fixed React script, its hash. No 'strict-dynamic': pre-built page shells load
 *   Next.js's script files without a nonce, so they're allowed as this site's own.
 *   Development adds 'unsafe-eval' for React's error overlays.
 * - Connections: this site, plus Ably for real-time updates (ADR 0026). Stripe and
 *   Google are full-page redirects, so neither needs to be listed.
 * - Images: this site (photos go through /photos) and blob:/data: for upload previews.
 * - Styles: this site's stylesheets and inline styles. Next.js injects its error-screen
 *   styles without a nonce, and React sets `style` attributes for animations. CSS can't
 *   run code, and the usual way it leaks data (loading an image or font from elsewhere)
 *   is blocked by img-src and font-src.
 */

const ABLY = [
  "https://*.realtime.ably.net",
  "wss://*.realtime.ably.net",
  "https://*.ably-realtime.com",
  "wss://*.ably-realtime.com",
];

export const CSP_REPORT_PATH = "/api/csp-report";

/**
 * The one inline script without a nonce: React writes
 * `requestAnimationFrame(function(){$RT=performance.now()});` into the pre-built shell
 * of every partially prerendered page, before any request (and so any nonce) exists.
 * It never changes, so it's allowed by its hash. A test fails if React's copy changes.
 */
export const REACT_TIMING_SCRIPT = "requestAnimationFrame(function(){$RT=performance.now()});";
export const REACT_TIMING_SCRIPT_HASH = "sha256-7mu4H06fwDCjmnxxr/xNHyuQC6pLTHr4M2E4jXw5WZs=";

export function cspDirectives(nonce: string, dev = false): Record<string, string[]> {
  return {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      `'${REACT_TIMING_SCRIPT_HASH}'`,
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:"],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...ABLY],
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "frame-src": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    // report-uri, not report-to: when both are set Chrome uses only the Reporting API,
    // which batches reports and, in testing, never delivered them; report-uri arrives at
    // once in Chrome, Safari and Firefox.
    "report-uri": [CSP_REPORT_PATH],
  };
}

export function cspHeader(nonce: string, dev = false): string {
  return Object.entries(cspDirectives(nonce, dev))
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}

/** A fresh, unguessable nonce for one response. */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes));
}
