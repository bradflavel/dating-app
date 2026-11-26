import "server-only";
import { headers } from "next/headers";
import { resolveAuthUrls } from "@/auth/urls";

/**
 * The address this request came in on, so Stripe sends people back to the same site
 * (and the same sign-in cookie). Only the app's own known addresses are accepted; any
 * other Host header falls back to the default address.
 */
export async function appOrigin(): Promise<string> {
  const urls = resolveAuthUrls(process.env);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const origin = host ? `${proto}://${host}` : null;
  return origin && urls.trustedOrigins.includes(origin) ? origin : urls.baseURL;
}
