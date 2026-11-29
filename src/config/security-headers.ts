import { cspHeader } from "./csp";

/**
 * HTTP security headers applied to every response (see next.config.ts), including
 * prerendered pages served from Vercel's cache.
 *
 * The full Content Security Policy (src/config/csp.ts, ADR 0034) is enforced, after a
 * report-only period with no violations in production. Browsers still report anything it
 * blocks to /api/csp-report. Setting CSP_MODE back to "report" makes it report-only
 * again, with the short policy (framing, plugins, <base>) enforced instead.
 */
export type SecurityHeader = { key: string; value: string };

export const CSP_MODE = "enforce" as "report" | "enforce";

const BASELINE_CSP = "frame-ancestors 'none'; base-uri 'self'; object-src 'none'";
const fullCsp = cspHeader(process.env.NODE_ENV === "development");

export const securityHeaders: SecurityHeader[] = [
  ...(CSP_MODE === "enforce"
    ? [{ key: "Content-Security-Policy", value: fullCsp }]
    : [
        { key: "Content-Security-Policy", value: BASELINE_CSP },
        { key: "Content-Security-Policy-Report-Only", value: fullCsp },
      ]),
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
