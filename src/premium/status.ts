/**
 * Which Stripe subscription statuses give Premium (ADR 0028). `past_due` still does while
 * Stripe retries a failed payment; once it gives up, the status changes and Premium ends.
 */
export const PREMIUM_STATUSES = ["active", "trialing", "past_due"] as const;

export function grantsPremium(status: string): boolean {
  return (PREMIUM_STATUSES as readonly string[]).includes(status);
}
