import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import { cspHeader, newNonce } from "@/config/csp";

/**
 * Runs before every page:
 *
 * 1. Sets the Content Security Policy with a fresh nonce (ADR 0034). Next.js reads the
 *    nonce from the request's policy header and adds it to its own scripts. It's sent in
 *    report-only mode first, so violations are reported (to /api/csp-report) without
 *    blocking anything, until it's clear nothing legitimate trips it.
 * 2. Sends signed-out visitors to the welcome page from signed-in pages. This only
 *    checks that a session cookie exists; the real check is requireUser() in each page,
 *    action and route handler (src/auth/session.ts).
 */

const SIGNED_IN = [
  "/home",
  "/onboarding",
  "/discover",
  "/likes",
  "/chats",
  "/chat",
  "/filters",
  "/people",
  "/demo",
  "/report",
  "/safety",
  "/moderation",
  "/premium",
  "/travel",
  "/searches",
  "/account",
];

const needsSignIn = (path: string) =>
  SIGNED_IN.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

/** "report" while trying the policy out; "enforce" once it's known to be right. */
const MODE: "report" | "enforce" = "report";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (needsSignIn(path) && !getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const nonce = newNonce();
  const policy = cspHeader(nonce, process.env.NODE_ENV === "development");
  const name =
    MODE === "enforce" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(name, policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(name, policy);
  return response;
}

export const config = {
  matcher: [
    {
      // Every page, but not API routes, Next.js's own files, or static files in /public.
      source:
        "/((?!api|_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icon|apple-icon|.*\\.png$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
