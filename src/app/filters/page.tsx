import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { ChevronLeftIcon, CrownIcon } from "@/components/icons";
import { getFilters, searchChoicesFor } from "@/discovery/data";
import { FILTER_FIELDS } from "@/discovery/filter-fields";
import { getFilterSettings } from "@/discovery/filters";
import { onboardingStatus } from "@/profile/guard";
import { SHOW_ME, showMeFor } from "@/profile/options";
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
      <p className="text-body-s text-fg-muted -mt-3">Every filter is free.</p>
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
  const choices = searchChoicesFor(filters.preferences.interestedIn);
  const defaults = {
    showMe: showMeFor(filters.interestedIn) ?? choices.at(-1) ?? "everyone",
    ageMin: filters.ageMin,
    ageMax: filters.ageMax,
    maxDistanceKm: filters.maxDistanceKm,
    respectPreferences: filters.respectPreferences,
    hideLiked: filters.hideLiked,
    showPassed: filters.showPassed,
  };
  const p = filters.preferences;
  const openTo =
    SHOW_ME.find((s) => s.value === showMeFor(p.interestedIn))?.label ?? "Some genders";
  return (
    <>
      <Link
        href="/preferences"
        className="bg-subtle flex items-center justify-between gap-3 rounded-lg p-4"
      >
        <span className="flex flex-col gap-0.5">
          <span className="text-label-s text-fg-muted font-semibold">Your preferences</span>
          <span className="text-body-m text-fg">
            {openTo} · {p.ageMin}–{p.ageMax} · up to {p.maxDistanceKm} km
          </span>
          <span className="text-body-s text-fg-muted">
            Who you&rsquo;re open to, and so who sees you. Your search below only changes what you
            see.
          </span>
        </span>
        <span className="text-fg-brand text-body-s shrink-0 font-semibold">Edit</span>
      </Link>
      {/* Keyed by the saved values. Next keeps this page alive between visits, and the form
          copies its defaults into state once, so fresh values must rebuild it. */}
      <FiltersForm
        key={JSON.stringify({ defaults, initial, choices })}
        defaults={defaults}
        showMeChoices={SHOW_ME.filter((s) => choices.includes(s.value))}
        more={{ initial, canFilter: more.canFilter, myInterests: more.myInterests }}
      />
    </>
  );
}
