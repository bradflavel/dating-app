import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/auth/session";
import { refreshPremium, syncCheckout } from "@/premium/sync";

/**
 * Where Stripe sends people back to, after Checkout or after managing their subscription
 * (ADR 0028). It re-reads the subscription from Stripe, so the Premium page is up to date
 * straight away, without waiting for (or, on previews, ever getting) a webhook.
 */
const CHECKOUT_SESSION = /^cs_(test|live)_[A-Za-z0-9]{1,250}$/;

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  const sessionId = request.nextUrl.searchParams.get("session_id");
  let destination = "/premium";
  try {
    if (sessionId) {
      if (CHECKOUT_SESSION.test(sessionId)) {
        const synced = await syncCheckout(user.id, sessionId);
        destination = synced ? "/premium?welcome=1" : "/premium?pending=1";
      }
    } else {
      await refreshPremium(user.id);
    }
  } catch {
    // Stripe couldn't be reached. The webhook or the next visit will catch up.
    destination = "/premium?pending=1";
  }
  redirect(destination);
}
