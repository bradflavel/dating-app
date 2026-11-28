import "server-only";
import Stripe from "stripe";
import { billingEnv } from "@/env";

/**
 * The parts of Stripe this app uses (ADR 0028), behind one small interface so tests can
 * stand in for Stripe without network calls. Everything else talks to this, never to the
 * Stripe SDK directly.
 */
export type BillingApi = {
  subscription(id: string): Promise<Stripe.Subscription>;
  checkoutSession(id: string): Promise<Stripe.Checkout.Session>;
  createCheckout(params: Stripe.Checkout.SessionCreateParams): Promise<{ url: string | null }>;
  createPortal(customer: string, returnUrl: string): Promise<{ url: string }>;
  price(id: string): Promise<Stripe.Price>;
  /** Ends a subscription now, not at the end of the period (account deletion). */
  cancelSubscription(id: string): Promise<unknown>;
  /** Deletes a customer, which also removes their saved card and email from Stripe. */
  deleteCustomer(id: string): Promise<unknown>;
};

let testApi: BillingApi | undefined;
let client: Stripe | undefined;

/** Test helper: use a fake Stripe (or reset with undefined). */
export function setBillingApiForTests(next: BillingApi | undefined): void {
  testApi = next;
}

export function billingApi(): BillingApi {
  if (testApi) return testApi;
  // billingEnv() only accepts test-mode keys, so this can never charge a real card.
  const stripe = (client ??= new Stripe(billingEnv().STRIPE_SECRET_KEY, {
    maxNetworkRetries: 2,
    timeout: 10_000,
  }));
  return {
    subscription: (id) => stripe.subscriptions.retrieve(id),
    checkoutSession: (id) => stripe.checkout.sessions.retrieve(id),
    createCheckout: (params) => stripe.checkout.sessions.create(params),
    createPortal: (customer, returnUrl) =>
      stripe.billingPortal.sessions.create({ customer, return_url: returnUrl }),
    price: (id) => stripe.prices.retrieve(id),
    cancelSubscription: (id) => stripe.subscriptions.cancel(id),
    deleteCustomer: (id) => stripe.customers.del(id),
  };
}

/** Checks a webhook's signature and returns the event, or throws if it isn't from Stripe. */
export function verifiedEvent(body: string, signature: string, secret: string) {
  return Stripe.webhooks.constructEventAsync(body, signature, secret);
}
