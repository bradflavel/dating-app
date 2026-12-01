/**
 * The Content Security Policy (ADR 0034). It limits where a page can load code from and
 * talk to, so even if a script were injected, it couldn't load more code from elsewhere
 * or send data to another site.
 *
 * - Scripts: files from this site, and inline scripts. Next.js streams page data as
 *   inline scripts, and on Vercel the parts of a partially prerendered page that are
 *   rendered per request never receive a nonce, so a nonce policy would block them.
 *   Development adds 'unsafe-eval' for React's error overlays.
 * - Connections: this site, plus Ably for real-time updates (ADR 0026). Stripe and
 *   Google are full-page redirects, so neither needs to be listed.
 * - Images: this site (photos go through /photos), blob:/data: for upload previews, and
 *   MapTiler's map images for the travel map (ADR 0039). Only images: the map library is
 *   bundled with the app, and place search goes through this site's server.
 * - Styles: this site's stylesheets and inline styles. Next.js injects some styles
 *   inline, and React sets `style` attributes for animations. The usual way CSS leaks
 *   data (loading an image or font from elsewhere) is blocked by img-src and font-src.
 */

const ABLY = [
  "https://*.realtime.ably.net",
  "wss://*.realtime.ably.net",
  "https://*.ably-realtime.com",
  "wss://*.ably-realtime.com",
];

/** Map images for the travel map (ADR 0039). */
const MAPTILER = "https://api.maptiler.com";

export const CSP_REPORT_PATH = "/api/csp-report";

export function cspDirectives(dev = false): Record<string, string[]> {
  return {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:", MAPTILER],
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

export function cspHeader(dev = false): string {
  return Object.entries(cspDirectives(dev))
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}
