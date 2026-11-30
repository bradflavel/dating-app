import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { HeartIcon, PlaneIcon, SlidersIcon } from "@/components/icons";
import { SwipeCard } from "@/components/discover/swipe-card";
import { ViewSwitch } from "@/components/discover/view-switch";
import { RewindButton } from "@/components/likes/undo-button";
import { GridTile, PersonCard, reasonLine } from "@/components/discover/person-card";
import { getFilters, listDiscover, touchActivity } from "@/discovery/data";
import { SORTS } from "@/discovery/options";
import { countFilterSettings } from "@/discovery/filters";
import { isDemoTester } from "@/discovery/testers";
import { countDiscoverSearch } from "@/discovery/search-limit";
import { logTiming } from "@/logging/timing";
import { discoverParamsSchema } from "@/discovery/validation";
import { likeAllowance } from "@/likes/data";
import { LIKE_WINDOW_HOURS } from "@/likes/options";
import { getTravel } from "@/premium/travel";
import { onboardingStatus } from "@/profile/guard";
import { SHOW_ME, showMeFor } from "@/profile/options";
import { SortSelect } from "./sort-select";

export const metadata: Metadata = { title: "Discover" };

export default function DiscoverPage({ searchParams }: PageProps<"/discover">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-6">
      <header className="flex items-center justify-between gap-4 px-2">
        <h1 className="font-display text-display-l text-fg font-semibold">Discover</h1>
        <Link href="/how-matching-works" className="text-body-s text-fg-muted underline">
          How matching works
        </Link>
      </header>
      <Suspense fallback={<p className="text-body-m text-fg-muted px-2">Finding people…</p>}>
        <Results searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/discover">["searchParams"] }) {
  const user = await requireUser();
  const next = await onboardingStatus(user.id);
  if (next) redirect(`/onboarding/${next}`);

  const { sort, page, first } = discoverParamsSchema.parse(await searchParams);
  const limit = await countDiscoverSearch(user.id, await headers());
  if (!limit.allowed) {
    const minutes = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
    return (
      <p role="status" className="bg-subtle text-body-m text-fg-muted rounded-lg p-4">
        You&rsquo;ve searched a lot in the last hour. Try again in about {minutes} minute
        {minutes === 1 ? "" : "s"}.
      </p>
    );
  }
  await touchActivity(user.id);

  const viewer = { id: user.id, email: user.email };
  const filters = await getFilters(user.id);
  const view = filters?.view ?? "list";
  // Swipe shows one undecided person at a time, so it only needs the first.
  const swipe = view === "swipe";
  const [{ total, people }, moreFilters, allowance, travel] = await logTiming(
    () =>
      Promise.all([
        listDiscover(viewer, { sort, pages: swipe ? 1 : page, undecided: swipe, first }),
        countFilterSettings(user.id),
        likeAllowance(user.id),
        getTravel(user.id),
      ]),
    // Durations only, nothing about who's looking.
    ([list], ms) => `discover: ${ms} ms, ${list.people.length} of ${list.total} people, ${view}`,
  );
  const premium = allowance.remaining === null;
  const showMe = filters && SHOW_ME.find((s) => s.value === showMeFor(filters.interestedIn));

  return (
    <>
      <div className="flex items-center gap-2 px-2 pb-1">
        {/* Only the chips scroll; the Filters button always stays in view. Chips fade out at
            the right edge instead of being cut off against the button. */}
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto [scrollbar-width:none] [mask-image:linear-gradient(to_right,#000_calc(100%-1.5rem),transparent)]">
          {travel.active && travel.city && (
            <Link
              href="/travel"
              className="bg-premium-subtle text-fg-premium flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold whitespace-nowrap"
            >
              <PlaneIcon size={16} />
              {travel.city.label}
            </Link>
          )}
          <FilterChip>{`${showMe?.label ?? "Everyone"} · ${filters?.ageMin}–${filters?.ageMax}`}</FilterChip>
          <FilterChip>{`≤ ${filters?.maxDistanceKm} km`}</FilterChip>
          {filters && !filters.respectPreferences && <FilterChip>Wider search</FilterChip>}
          {filters?.hideLiked && <FilterChip>Liked hidden</FilterChip>}
          {filters?.showPassed && <FilterChip>Showing passed</FilterChip>}
          {moreFilters > 0 && (
            <FilterChip>{`+${moreFilters} filter${moreFilters === 1 ? "" : "s"}`}</FilterChip>
          )}
          {/* Lets the last chip scroll clear of the fade. */}
          <span aria-hidden className="w-4 shrink-0" />
        </div>
        <Link
          href="/filters"
          className="bg-inverse text-fg-inverse flex size-10 shrink-0 items-center justify-center rounded-full"
        >
          <SlidersIcon />
          <span className="sr-only">Filters</span>
        </Link>
      </div>

      <div className="px-2">
        <ViewSwitch view={view} />
      </div>
      <div className="flex items-center justify-between gap-2 px-2">
        <p
          className="text-body-s text-fg-muted flex min-w-0 items-center gap-1.5 whitespace-nowrap"
          aria-live="polite"
        >
          <span>{swipe ? `${total} to go` : `${total} ${total === 1 ? "person" : "people"}`}</span>
          <span aria-hidden>·</span>
          {allowance.remaining === null ? (
            <span className="text-fg-brand flex items-center gap-1">
              <HeartIcon size={14} />
              Unlimited likes
            </span>
          ) : (
            <span
              className={`flex items-center gap-1 ${allowance.remaining > 0 ? "text-fg-brand" : "text-fg-danger"}`}
              title={`Each like comes back ${LIKE_WINDOW_HOURS} hours after you use it.`}
            >
              <HeartIcon size={14} />
              {allowance.remaining} likes left
            </span>
          )}
        </p>
        <SortSelect value={sort} options={SORTS} />
      </div>
      {allowance.remaining === 0 && (
        <p className="text-body-s text-fg-danger px-2">
          Each like comes back {LIKE_WINDOW_HOURS} hours after you used it.{" "}
          <Link href="/premium" className="text-fg-brand font-semibold underline">
            Premium has no daily limit.
          </Link>
        </p>
      )}

      {people.length === 0 ? (
        swipe ? (
          <SwipeDone canUndo={premium} />
        ) : (
          <Empty
            tester={isDemoTester(user.email)}
            travellingTo={travel.active ? (travel.city?.label ?? null) : null}
          />
        )
      ) : swipe ? (
        // Keyed by person, so each new card starts fresh in the middle.
        <SwipeCard
          key={people[0].userId}
          userId={people[0].userId}
          name={people[0].firstName}
          age={people[0].age}
          distance={people[0].distance}
          reason={reasonLine(people[0])}
          photoId={people[0].photoId}
          isDemo={people[0].isDemo}
          likesLeft={allowance.remaining}
          visiting={people[0].visiting}
          canUndo={premium}
        />
      ) : view === "grid" ? (
        <ul className="grid grid-cols-2 gap-3">
          {people.map((p) => (
            <li key={p.userId}>
              <GridTile person={p} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="flex flex-col gap-3">
          {people.map((p) => (
            <li key={p.userId}>
              <PersonCard person={p} likesLeft={allowance.remaining} />
            </li>
          ))}
        </ul>
      )}

      {!swipe && people.length < total && (
        <Link
          href={`/discover?sort=${sort}&page=${page + 1}`}
          scroll={false}
          className="border-border-strong text-fg bg-surface rounded-full border px-6 py-3 text-center text-base font-semibold"
        >
          Show more
        </Link>
      )}
    </>
  );
}

function FilterChip({ children }: { children: string }) {
  return (
    <Link
      href="/filters"
      className="border-border-brand text-fg-brand bg-brand-subtle shrink-0 rounded-full border px-3.5 py-2 text-sm font-semibold whitespace-nowrap"
    >
      {children}
    </Link>
  );
}

function Empty({ tester, travellingTo }: { tester: boolean; travellingTo: string | null }) {
  return (
    <div className="bg-subtle flex flex-col gap-3 rounded-xl p-5">
      <p className="text-body-m text-fg font-semibold">
        {travellingTo ? `Nobody near ${travellingTo} fits right now` : "Nobody fits right now"}
      </p>
      <p className="text-body-s text-fg-muted">Try widening your search.</p>
      <Link href="/filters" className="text-fg-brand text-body-m font-semibold">
        Change filters
      </Link>
      {travellingTo && (
        <Link href="/travel" className="text-fg-brand text-body-m font-semibold">
          Change city or go home
        </Link>
      )}
      {tester && (
        <Link href="/demo" className="text-fg-brand text-body-m font-semibold">
          Create demo profiles
        </Link>
      )}
    </div>
  );
}

function SwipeDone({ canUndo }: { canUndo: boolean }) {
  return (
    <div className="bg-subtle flex flex-col gap-3 rounded-xl p-5">
      <div className="flex justify-end">
        <RewindButton canUndo={canUndo} />
      </div>
      <p className="text-body-m text-fg font-semibold">You&rsquo;ve seen everyone for now</p>
      <p className="text-body-s text-fg-muted">
        Swipe only shows people you haven&rsquo;t decided on yet. Switch to List or Grid to see
        people you&rsquo;ve liked or matched with, or widen your filters to meet new people.
      </p>
      <Link href="/filters" className="text-fg-brand text-body-m font-semibold">
        Change filters
      </Link>
    </div>
  );
}
