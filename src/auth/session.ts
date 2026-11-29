import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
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
  // Wait for a real request first. Next.js renders signed-in pages a second time after
  // each response, to cache a runtime prefetch (partial prefetching). Without this, that
  // render looked up the session and ran each page's queries again, only to discard the
  // results: twice the database work, and rate limits counted twice (ADR 0035). Code after
  // connection() never runs in prerenders or prefetches. It also means the build never
  // tries to prerender this, so auth secrets are only needed once a real request arrives.
  await connection();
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
