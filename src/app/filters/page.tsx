import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { ChevronLeftIcon, CrownIcon } from "@/components/icons";
import { getFilters } from "@/discovery/data";
import { FILTER_FIELDS } from "@/discovery/filter-fields";
import { getFilterSettings } from "@/discovery/filters";
import { onboardingStatus } from "@/profile/guard";
import { showMeFor } from "@/profile/options";
import { FiltersForm } from "./filters-form";

export const metadata: Metadata = { title: "Filters" };

export default function FiltersPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-6">
      <header className="flex items-center gap-3">
        <Link href="/discover" aria-label="Back to Discover" className="text-fg -m-2 p-2">
          <ChevronLeftIcon size={24} />
        </Link>
        <h1 className="text-heading-l text-fg font-semibold">Filters</h1>
        <Link
          href="/searches"
          className="bg-premium-subtle text-fg-premium ml-auto flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold"
        >
          <CrownIcon size={16} />
          Saved searches
        </Link>
      </header>
      <p className="bg-subtle text-body-s text-fg-muted rounded-lg p-4">
        Every filter is free. Filters work both ways: you&rsquo;ll only see people whose filters you
        fit too.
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
  const [filters, more] = await Promise.all([getFilters(user.id), getFilterSettings(user.id)]);
  if (!filters) redirect("/onboarding/about");
  const initial = Object.fromEntries(
    FILTER_FIELDS.map((field) => [
      field,
      {
        values: more.settings[field]?.values ?? [],
        dealbreaker: more.settings[field]?.dealbreaker ?? false,
      },
    ]),
  ) as Parameters<typeof FiltersForm>[0]["more"]["initial"];
  const defaults = {
    showMe: showMeFor(filters.interestedIn) ?? "everyone",
    ageMin: filters.ageMin,
    ageMax: filters.ageMax,
    maxDistanceKm: filters.maxDistanceKm,
    hideLiked: filters.hideLiked,
    showPassed: filters.showPassed,
  };
  return (
    // Keyed by the saved values. Next keeps this page alive between visits, and the form
    // copies its defaults into state once, so fresh values must rebuild it. Without the
    // key, reopening Filters showed the values from the previous visit.
    <FiltersForm
      key={JSON.stringify({ defaults, initial })}
      defaults={defaults}
      more={{ initial, canFilter: more.canFilter, myInterests: more.myInterests }}
    />
  );
}
