import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { ChevronLeftIcon } from "@/components/icons";
import { InfoTip } from "@/components/ui/info-tip";
import { getFilters } from "@/discovery/data";
import { onboardingStatus } from "@/profile/guard";
import { showMeFor } from "@/profile/options";
import { PreferencesForm } from "./preferences-form";

export const metadata: Metadata = { title: "Your preferences" };

/** Who you're open to (ADR 0037). Separate from your search, so searching never hides you. */
export default function PreferencesPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-6">
      <header className="flex items-center gap-3">
        <Link href="/filters" aria-label="Back to filters" className="text-fg -m-2 p-2">
          <ChevronLeftIcon size={24} />
        </Link>
        <h1 className="text-heading-l text-fg font-semibold">Your preferences</h1>
        <InfoTip id="preferences-tip" label="About preferences">
          These decide who sees you. People outside them only see you if they choose a wider search,
          and gender always has to match both ways.
        </InfoTip>
      </header>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Preferences />
      </Suspense>
    </main>
  );
}

async function Preferences() {
  const user = await requireUser();
  const next = await onboardingStatus(user.id);
  if (next) redirect(`/onboarding/${next}`);
  const filters = await getFilters(user.id);
  if (!filters) redirect("/onboarding/about");
  const p = filters.preferences;
  const defaults = {
    showMe: showMeFor(p.interestedIn) ?? null,
    ageMin: p.ageMin,
    ageMax: p.ageMax,
    maxDistanceKm: p.maxDistanceKm,
  };
  return <PreferencesForm key={JSON.stringify(defaults)} defaults={defaults} />;
}
