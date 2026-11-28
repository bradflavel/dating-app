import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Fast, optimistic redirect for signed-out visitors to signed-in pages.
 *
 * This only checks that a session cookie exists; it doesn't validate it. The real
 * check is requireUser() in each page, action and route handler (src/auth/session.ts).
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/home/:path*",
    "/onboarding/:path*",
    "/discover/:path*",
    "/matches/:path*",
    "/chats/:path*",
    "/chat/:path*",
    "/filters/:path*",
    "/people/:path*",
    "/demo/:path*",
    "/report/:path*",
    "/safety/:path*",
    "/moderation/:path*",
    "/likes/:path*",
    "/premium/:path*",
    "/travel/:path*",
    "/searches/:path*",
    "/account/:path*",
  ],
};
