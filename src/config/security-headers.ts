import { cspHeader } from "./csp";

/**
 * HTTP security headers applied to every response (see next.config.ts), including
 * prerendered pages served from Vercel's cache.
 *
 * The full Content Security Policy (src/config/csp.ts, ADR 0034) is report-only at
 * first: browsers report what it would block to /api/csp-report, and the short policy
 * below (framing, plugins, <base>) stays enforced. Switching CSP_MODE to "enforce"
 * makes the full policy the enforced one.
 */
export type SecurityHeader = { key: string; value: string };

export const CSP_MODE = "report" as "report" | "enforce";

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
