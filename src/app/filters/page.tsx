import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { ChevronLeftIcon } from "@/components/icons";
import { getFilters } from "@/discovery/data";
import { onboardingStatus } from "@/profile/guard";
import { showMeFor } from "@/profile/options";
import { FiltersForm } from "./filters-form";

export const metadata: Metadata = { title: "Filters" };

export default function FiltersPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-6 pb-10">
      <header className="flex items-center gap-3">
        <Link href="/discover" aria-label="Back to Discover" className="text-fg -m-2 p-2">
          <ChevronLeftIcon size={24} />
        </Link>
        <h1 className="text-heading-l text-fg font-semibold">Filters</h1>
      </header>
      <p className="bg-subtle text-body-s text-fg-muted rounded-lg p-4">
        Every filter is free. Filters work both ways: you&rsquo;ll only see people whose filters you
        fit too. Interests, lifestyle and values filters are coming next.
      </p>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Filters />
      </Suspense>
    </main>
  );
}

async function Filters() {
  const user = await requireUser();
  const next = await onboardingStatus(user.id);
  if (next) redirect(`/onboarding/${next}`);
  const filters = await getFilters(user.id);
  if (!filters) redirect("/onboarding/about");
  return (
    <FiltersForm
      defaults={{
        showMe: showMeFor(filters.interestedIn) ?? "everyone",
        ageMin: filters.ageMin,
        ageMax: filters.ageMax,
        maxDistanceKm: filters.maxDistanceKm,
      }}
    />
  );
}
