import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { ChevronLeftIcon, CrownIcon } from "@/components/icons";
import { SavedSearches } from "@/components/premium/saved-searches";
import { hasPremium } from "@/premium/data";
import { alertsOn, listSavedSearches, MAX_SAVED_SEARCHES } from "@/premium/searches";

export const metadata: Metadata = { title: "Saved searches" };

/** Saved searches and new-people alerts (Premium, ADR 0030). */
export default function SearchesPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-4 pb-10">
      <Link href="/filters" aria-label="Back to filters" className="text-fg -ml-2 w-fit p-2">
        <ChevronLeftIcon size={24} />
      </Link>
      <h1 className="font-display text-display-l text-fg font-semibold">Saved searches</h1>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Searches />
      </Suspense>
    </main>
  );
}

async function Searches() {
  const user = await requireUser();
  const premium = await hasPremium(user.id);
  if (!premium) {
    return (
      <div className="bg-premium-subtle flex flex-col items-start gap-3 rounded-xl p-5">
        <p className="text-body-m text-fg">
          Save sets of filters to switch between in one tap, and get told when new people fit your
          search. Saved searches come with Premium. Every filter itself stays free.
        </p>
        <Link
          href="/premium"
          className="bg-premium text-on-premium flex items-center gap-2 rounded-full px-6 py-3 text-base font-semibold"
        >
          <CrownIcon size={18} />
          See Premium
        </Link>
      </div>
    );
  }
  const [searches, alerts] = await Promise.all([listSavedSearches(user.id), alertsOn(user.id)]);
  return <SavedSearches searches={searches} alerts={alerts} max={MAX_SAVED_SEARCHES} />;
}
