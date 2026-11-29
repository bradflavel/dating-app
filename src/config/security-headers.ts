/**
 * HTTP security headers applied to every response (see next.config.ts).
 *
 * The full Content-Security-Policy, with a nonce for scripts, is set per request by
 * src/proxy.ts (src/config/csp.ts, ADR 0034). This shorter policy stays on every
 * response because it's the only one on API routes and static files; where both are
 * sent, the browser applies both.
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
