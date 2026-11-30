import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { CheckIcon, ChevronLeftIcon, CrownIcon } from "@/components/icons";
import { LocalDate } from "@/components/ui/local-date";
import { BillingButton } from "@/components/premium/billing-button";
import { billingConfigured } from "@/env";
import { getSubscription, premiumPrice } from "@/premium/data";
import { ALWAYS_FREE, PREMIUM_FEATURES } from "@/premium/options";
import { freshenSubscription } from "@/premium/sync";

export const metadata: Metadata = { title: "Premium" };

/** Premium (ADR 0013, ADR 0028): convenience only, one published price, test mode. */
export default function PremiumPage({ searchParams }: PageProps<"/premium">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-4 pb-10">
      <Link href="/home" aria-label="Back to profile" className="text-fg -ml-2 w-fit p-2">
        <ChevronLeftIcon size={24} />
      </Link>
      <h1 className="font-display text-display-l text-fg flex items-center gap-3 font-semibold">
        <CrownIcon size={30} className="text-premium" />
        Premium
      </h1>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Premium searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Premium({ searchParams }: { searchParams: PageProps<"/premium">["searchParams"] }) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  if (billingConfigured()) await freshenSubscription(user.id);
  const [subscription, price] = await Promise.all([getSubscription(user.id), premiumPrice()]);
  const active = subscription?.active ?? false;

  return (
    <>
      {query.welcome === "1" && active && (
        <p role="status" className="bg-success-subtle text-fg text-body-m rounded-xl p-4">
          Welcome to Premium. Your likes are unlimited, and you can see who likes you.
        </p>
      )}
      {query.pending === "1" && !active && (
        <p role="status" className="bg-subtle text-fg text-body-m rounded-xl p-4">
          We&rsquo;re still confirming your payment with Stripe. It usually takes a few seconds, so
          check back in a moment.
        </p>
      )}

      {active && subscription ? (
        <section className="bg-premium-subtle flex flex-col gap-3 rounded-xl p-5">
          <p className="text-heading-s text-fg font-semibold">You have Premium</p>
          <p className="text-body-s text-fg-muted">
            {subscription.endsAtPeriodEnd ? (
              <>
                It ends on{" "}
                <LocalDate iso={subscription.renewsOrEndsAt.toISOString()} style="full" /> and
                won&rsquo;t renew.
              </>
            ) : (
              <>
                It renews on{" "}
                <LocalDate iso={subscription.renewsOrEndsAt.toISOString()} style="full" />.
              </>
            )}
            {subscription.status === "past_due" &&
              " Your last payment didn't go through, so Stripe is trying again. Update your card to keep Premium."}
          </p>
          <BillingButton kind="manage" />
          <Link href="/likes" className="text-fg-brand text-body-m font-semibold">
            See who likes you
          </Link>
        </section>
      ) : (
        <section className="bg-surface border-border flex flex-col gap-4 rounded-xl border p-5">
          {price ? (
            <p className="text-fg">
              <span className="font-display text-display-l font-semibold">{price.amount}</span>{" "}
              <span className="text-body-m text-fg-muted">a {price.interval}</span>
            </p>
          ) : null}
          <p className="text-body-s text-fg-muted">
            One price for everyone, whatever your age, gender or location. Cancel any time, and
            Premium lasts until the end of the period you&rsquo;ve paid for.
          </p>
          {billingConfigured() && price ? (
            <BillingButton kind="subscribe" />
          ) : (
            <p className="text-body-s text-fg-muted">
              Payments aren&rsquo;t available on this version of the app right now.
            </p>
          )}
          {subscription && <BillingButton kind="manage" />}
        </section>
      )}

      <section className="flex flex-col gap-3" aria-labelledby="includes-heading">
        <h2 id="includes-heading" className="text-heading-s text-fg font-semibold">
          What Premium adds
        </h2>
        <ul className="flex flex-col gap-3">
          {PREMIUM_FEATURES.map((f) => (
            <li key={f.label} className="flex gap-3">
              <CrownIcon size={18} className="text-premium mt-0.5 shrink-0" />
              <span>
                {active && f.href ? (
                  <Link href={f.href} className="text-body-m text-fg-brand block font-semibold">
                    {f.label} ›
                  </Link>
                ) : (
                  <span className="text-body-m text-fg block font-semibold">{f.label}</span>
                )}
                <span className="text-body-s text-fg-muted">{f.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section
        className="bg-subtle flex flex-col gap-3 rounded-xl p-5"
        aria-labelledby="free-heading"
      >
        <h2 id="free-heading" className="text-heading-s text-fg font-semibold">
          Always free
        </h2>
        <ul className="flex flex-col gap-2">
          {ALWAYS_FREE.map((item) => (
            <li key={item} className="text-body-m text-fg flex gap-2">
              <CheckIcon size={18} className="text-fg-brand mt-0.5 shrink-0" />
              {item}
            </li>
          ))}
        </ul>
      </section>

      <p className="text-caption text-fg-muted">
        This is a portfolio project, so payments run in Stripe&rsquo;s test mode and no real money
        is taken. To try it, pay with the test card 4242 4242 4242 4242, any future expiry date and
        any three-digit CVC. Card details go to Stripe and never reach this app.
      </p>
    </>
  );
}
