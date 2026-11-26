"use client";
import { useState, useTransition } from "react";
import { manageSubscription, startCheckout } from "@/premium/actions";

/** Sends the person to Stripe: Checkout to subscribe, or the portal to manage (ADR 0028). */
export function BillingButton({ kind }: { kind: "subscribe" | "manage" }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const subscribe = kind === "subscribe";
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            // On success the action redirects to Stripe, so this only returns on a problem.
            const result = await (subscribe ? startCheckout() : manageSubscription());
            setError(result?.error ?? null);
          })
        }
        className={
          subscribe
            ? "bg-premium text-on-premium w-full rounded-full px-6 py-3.5 text-base font-semibold transition-opacity disabled:opacity-60"
            : "border-border-strong text-fg bg-surface w-full rounded-full border px-6 py-3.5 text-base font-semibold disabled:opacity-60"
        }
      >
        {pending ? "Opening Stripe…" : subscribe ? "Get Premium" : "Manage subscription"}
      </button>
      {error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {error}
        </p>
      )}
    </div>
  );
}
