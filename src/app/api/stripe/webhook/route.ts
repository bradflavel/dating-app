import { webhookSecret } from "@/env";
import { verifiedEvent } from "@/premium/stripe";
import { handleStripeEvent } from "@/premium/sync";

/**
 * Stripe's webhook (ADR 0028). The body is checked against Stripe's signature before
 * anything else, so nobody else can post events here. Events are only prompts: the app
 * then fetches the subscription from Stripe and stores what it says.
 *
 * Returning an error makes Stripe retry, so only a real failure does. Events this app
 * doesn't use, or from another environment, get a 200 and are ignored.
 */
const MAX_BODY = 512 * 1024;

export async function POST(request: Request) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return new Response("Webhooks aren't set up here", { status: 503 });
  }
  const secret = webhookSecret();
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });
  const body = await request.text();
  if (body.length > MAX_BODY) return new Response("Too large", { status: 413 });

  let event;
  try {
    event = await verifiedEvent(body, signature, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }
  const outcome = await handleStripeEvent(event);
  return Response.json({ received: true, outcome });
}
