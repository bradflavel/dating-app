import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { HeartIcon, SlidersIcon, SparklesIcon } from "@/components/icons";
import { SwipeCard } from "@/components/discover/swipe-card";
import { ViewSwitch } from "@/components/discover/view-switch";
import { LikeButtons } from "@/components/likes/like-buttons";
import { getFilters, listDiscover, touchActivity, type DiscoverPerson } from "@/discovery/data";
import { SORTS } from "@/discovery/options";
import { countFilterSettings } from "@/discovery/filters";
import { isDemoTester } from "@/discovery/testers";
import { discoverParamsSchema } from "@/discovery/validation";
import { likeAllowance } from "@/likes/data";
import { LIKE_WINDOW_HOURS } from "@/likes/options";
import { onboardingStatus } from "@/profile/guard";
import { SHOW_ME, showMeFor } from "@/profile/options";
import { consumeRateLimit } from "@/rate-limit";
import { SortSelect } from "./sort-select";

export const metadata: Metadata = { title: "Discover" };

/** Searches per person per hour. Generous for real use, a brake on scraping (ADR 0020). */
const SEARCHES_PER_HOUR = 120;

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

  const { sort, page } = discoverParamsSchema.parse(await searchParams);
  const limit = await consumeRateLimit(`discover:${user.id}`, SEARCHES_PER_HOUR, 3600);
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
  const [{ total, people }, moreFilters, allowance] = await Promise.all([
    listDiscover(viewer, { sort, pages: swipe ? 1 : page, undecided: swipe }),
    countFilterSettings(user.id),
    likeAllowance(user.id),
  ]);
  const showMe = filters && SHOW_ME.find((s) => s.value === showMeFor(filters.interestedIn));

  return (
    <>
      <div className="flex items-center gap-2 overflow-x-auto px-2 pb-1">
        <FilterChip>{`${showMe?.label ?? "Everyone"} · ${filters?.ageMin}–${filters?.ageMax}`}</FilterChip>
        <FilterChip>{`≤ ${filters?.maxDistanceKm} km`}</FilterChip>
        {filters?.hideLiked && <FilterChip>Liked hidden</FilterChip>}
        {filters?.showPassed && <FilterChip>Showing passed</FilterChip>}
        {moreFilters > 0 && (
          <FilterChip>{`+${moreFilters} filter${moreFilters === 1 ? "" : "s"}`}</FilterChip>
        )}
        <Link
          href="/filters"
          className="bg-inverse text-fg-inverse ml-auto flex size-10 shrink-0 items-center justify-center rounded-full"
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
          <span
            className={`flex items-center gap-1 ${allowance.remaining > 0 ? "text-fg-brand" : "text-fg-danger"}`}
            title={`Each like comes back ${LIKE_WINDOW_HOURS} hours after you use it.`}
          >
            <HeartIcon size={14} />
            {allowance.remaining} likes left
          </span>
        </p>
        <SortSelect value={sort} options={SORTS} />
      </div>
      {allowance.remaining === 0 && (
        <p className="text-body-s text-fg-danger px-2">
          Each like comes back {LIKE_WINDOW_HOURS} hours after you used it.
        </p>
      )}

      {people.length === 0 ? (
        swipe ? (
          <SwipeDone />
        ) : (
          <Empty tester={isDemoTester(user.email)} />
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

function reasonLine(p: DiscoverPerson): string {
  const n = p.sharedInterests.length;
  if (n === 0) return "You fit each other's filters";
  const some = p.sharedInterests.slice(0, 2).join(", ");
  return `${n} shared interest${n === 1 ? "" : "s"} · ${some}${n > 2 ? "…" : ""}`;
}

function PersonCard({ person: p, likesLeft }: { person: DiscoverPerson; likesLeft: number }) {
  // The buttons sit beside the link, not inside it: a link can't contain buttons.
  return (
    <div className="bg-surface border-border relative rounded-xl border">
      <Link href={`/people/${p.userId}`} className="flex gap-4 rounded-xl p-3">
        <div className="bg-muted aspect-3/4 w-28 shrink-0 overflow-hidden rounded-lg">
          {p.photoId && (
            // Served by the authenticated /photos route, so not next/image (ADR 0019).
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/photos/${p.photoId}/thumb`}
              alt=""
              loading="lazy"
              className="size-full object-cover"
            />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-1 py-1">
          <p className="text-heading-s text-fg font-semibold">
            {p.firstName}, {p.age}
            {p.isDemo && (
              <span className="bg-premium-subtle text-fg-premium ml-2 rounded-full px-2 py-0.5 align-middle text-xs font-semibold">
                Demo
              </span>
            )}
          </p>
          <p className="text-body-s text-fg-muted">{p.distance}</p>
          <p className="text-body-s text-fg-brand flex gap-1.5">
            <SparklesIcon size={16} className="mt-0.5 shrink-0" />
            <span>{reasonLine(p)}</span>
          </p>
        </div>
      </Link>
      <div className="absolute right-3 bottom-3">
        {p.relation === "none" ? (
          <LikeButtons
            userId={p.userId}
            name={p.firstName}
            photoId={p.photoId}
            likesLeft={likesLeft}
          />
        ) : (
          <RelationBadge relation={p.relation} />
        )}
      </div>
    </div>
  );
}

/** Photo-first browsing: tap someone to see their profile and decide there. */
function GridTile({ person: p }: { person: DiscoverPerson }) {
  return (
    <Link
      href={`/people/${p.userId}`}
      className="bg-muted relative block aspect-3/4 overflow-hidden rounded-xl"
    >
      {p.photoId && (
        // Served by the authenticated /photos route, so not next/image (ADR 0019).
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/photos/${p.photoId}/thumb`}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      )}
      {p.relation !== "none" && (
        <span className="absolute top-2 right-2">
          <RelationBadge relation={p.relation} small />
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 flex flex-col bg-linear-to-t from-black/70 to-transparent px-3 pt-8 pb-2.5 text-white">
        <span className="text-body-m font-semibold">
          {p.firstName}, {p.age}
          {p.isDemo && <span className="text-xs font-semibold opacity-80"> · Demo</span>}
        </span>
        <span className="text-caption opacity-90">{p.distance}</span>
      </span>
    </Link>
  );
}

/** How a card shows someone you've already acted on (ADR 0022). */
function RelationBadge({
  relation,
  small = false,
}: {
  relation: "liked" | "matched" | "passed";
  small?: boolean;
}) {
  const styles = {
    matched: "bg-brand text-on-brand",
    liked: "bg-brand-subtle text-fg-brand",
    passed: "bg-subtle text-fg-muted",
  }[relation];
  const label = { matched: "Matched", liked: "Liked", passed: "Passed" }[relation];
  return (
    <span
      className={`flex items-center gap-1.5 rounded-full font-semibold ${small ? "px-2.5 py-1 text-xs" : "px-3.5 py-2 text-sm"} ${styles}`}
    >
      {relation !== "passed" && <HeartIcon size={small ? 12 : 16} />}
      {label}
    </span>
  );
}

function Empty({ tester }: { tester: boolean }) {
  return (
    <div className="bg-subtle flex flex-col gap-3 rounded-xl p-5">
      <p className="text-body-m text-fg font-semibold">Nobody fits right now</p>
      <p className="text-body-s text-fg-muted">
        Discover only shows people who fit your filters and whose filters you fit too. Widening your
        distance or age range usually helps.
      </p>
      <Link href="/filters" className="text-fg-brand text-body-m font-semibold">
        Change filters
      </Link>
      {tester && (
        <Link href="/demo" className="text-fg-brand text-body-m font-semibold">
          Create demo profiles
        </Link>
      )}
    </div>
  );
}

function SwipeDone() {
  return (
    <div className="bg-subtle flex flex-col gap-3 rounded-xl p-5">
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
