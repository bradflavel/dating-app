/**
 * HTTP security headers applied to every response (see next.config.ts).
 *
 * A full script-level Content-Security-Policy is deliberately deferred until
 * the third-party origins (Ably, Stripe, Vercel Blob) are known. See
 * docs/roadmap.md, Phase 7. The directives below restrict framing, plugins and
 * <base> hijacking without risking breaking scripts or styles.
 */
export type SecurityHeader = { key: string; value: string };

export const securityHeaders: SecurityHeader[] = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
  // Legacy fallback for browsers that ignore CSP frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  {
    // Camera is allowed for our own origin (profile photos), and geolocation
    // for distance-based discovery. Everything else is off.
    key: "Permissions-Policy",
    value:
      "camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), browsing-topics=()",
  },
];
