import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getAuth } from "./server";

/**
 * Data access layer for "who is signed in?". Pages, route handlers and actions must
 * call these on the server. proxy.ts only does a fast, optimistic cookie check and is
 * not a security boundary.
 *
 * Reading the session reads request cookies, so callers must render inside <Suspense>.
 */
export type CurrentUser = { id: string; name: string; email: string; image: string | null };

// Cached per request, so a page whose parts each check the session only looks it up once.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Read the request first. It tells Next this runs at request time, so the build never
  // tries to prerender it, and auth secrets are only needed once a real request arrives.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const { id, name, email, image } = session.user;
  return { id, name, email, image: image ?? null };
});

/** Returns the signed-in user, or redirects to the welcome page. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  return user;
}
