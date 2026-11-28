import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CONFIRM_WORD } from "@/account/options";
import { requireUser } from "@/auth/session";
import { ChevronLeftIcon } from "@/components/icons";
import { getSubscription } from "@/premium/data";
import { DeleteForm } from "./delete-form";

export const metadata: Metadata = { title: "Delete account" };

/** Deleting your account (ADR 0032): what goes, what's kept and why, then a confirmation. */
export default function DeleteAccountPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-4 pb-10">
      <Link href="/home" aria-label="Back to profile" className="text-fg -ml-2 w-fit p-2">
        <ChevronLeftIcon size={24} />
      </Link>
      <h1 className="font-display text-display-l text-fg font-semibold">Delete account</h1>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Details />
      </Suspense>
    </main>
  );
}

async function Details() {
  const user = await requireUser();
  const subscription = await getSubscription(user.id);
  return (
    <>
      <section className="flex flex-col gap-2">
        <h2 className="text-heading-s text-fg font-semibold">
          What&rsquo;s deleted, straight away
        </h2>
        <ul className="text-body-m text-fg list-disc pl-5">
          <li>Your profile, photos, interests and answers</li>
          <li>Your likes, matches and chats (for the other person too)</li>
          <li>Your filters, saved searches and notification devices</li>
          <li>Your sign-in with Google for this app</li>
        </ul>
      </section>
      {subscription?.active && (
        <p className="bg-premium-subtle text-fg text-body-s rounded-xl p-4">
          Your Premium subscription is cancelled straight away, with no further charges, and your
          payment details are removed from Stripe.
        </p>
      )}
      <section className="flex flex-col gap-2">
        <h2 className="text-heading-s text-fg font-semibold">What&rsquo;s kept, and why</h2>
        <p className="text-body-s text-fg-muted">
          If you reported someone, or someone reported you, the report is kept for safety until a
          moderator deals with it, then deleted a year later. If your account was suspended, a
          record of that is kept so the same account can&rsquo;t simply start again.
          {subscription &&
            " Stripe keeps its own records of past payments, as payment rules require."}
        </p>
      </section>
      <p className="text-body-s text-fg-muted">This can&rsquo;t be undone.</p>
      <DeleteForm word={CONFIRM_WORD} />
    </>
  );
}
