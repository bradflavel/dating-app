import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { CheckIcon, ChevronLeftIcon, MessageIcon, SparklesIcon } from "@/components/icons";
import { SwipeableProfile } from "@/components/discover/swipeable-profile";
import { LikeButtons } from "@/components/likes/like-buttons";
import { UndoPassButton } from "@/components/likes/undo-button";
import { SafetyMenu } from "@/components/safety/safety-menu";
import { getVisibleProfile } from "@/discovery/data";
import { lifestyleChips } from "@/discovery/describe";
import { likeAllowance } from "@/likes/data";
import { consumeRateLimit } from "@/rate-limit";

export const metadata: Metadata = { title: "Profile" };

/** Profile views per person per hour (ADR 0020). */
const PROFILE_VIEWS_PER_HOUR = 300;

export default function PersonPage({ params, searchParams }: PageProps<"/people/[userId]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-10">
      <Suspense fallback={<p className="text-body-m text-fg-muted p-6">Loading…</p>}>
        <Person params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Person({
  params,
  searchParams,
}: {
  params: PageProps<"/people/[userId]">["params"];
  searchParams: PageProps<"/people/[userId]">["searchParams"];
}) {
  const [{ userId }, { from }] = await Promise.all([params, searchParams]);
  const user = await requireUser();
  const limit = await consumeRateLimit(`profile:${user.id}`, PROFILE_VIEWS_PER_HOUR, 3600);
  if (!limit.allowed) {
    return (
      <p role="status" className="text-body-m text-fg-muted p-6">
        You&rsquo;ve viewed a lot of profiles in the last hour. Try again a bit later.
      </p>
    );
  }
  // Same rule as Discover: if you can't see them there, the page doesn't exist for you.
  const person = await getVisibleProfile({ id: user.id, email: user.email }, userId);
  if (!person) notFound();

  const isSelf = person.userId === user.id;
  const allowance = await likeAllowance(user.id);
  const premium = allowance.remaining === null;
  const chips = lifestyleChips(person.lifestyle);
  const shared = person.sharedInterests;
  // Only claims what's true: someone who liked you, or a match, may be outside the filters.
  const reasons = [
    person.likedYou && !person.matched && `${person.firstName} liked you`,
    // Labels keep their own capitals ("AI & robotics"), so they're not lower-cased.
    shared.length > 0 && `You both like ${listOf(shared)}`,
    person.matchesYourFilters.length > 0 &&
      `Matches what you're looking for: ${listOf(person.matchesYourFilters)}`,
    person.discoverable
      ? `${person.distance} away, within your ${person.viewerSearchKm} km`
      : `${person.distance} away`,
    person.visiting && `${person.firstName} is visiting ${person.visiting} in travel mode`,
    person.fitsTheirPreferences
      ? `You fit ${person.firstName}'s preferences too`
      : !person.matched && !person.likedYou && `Outside ${person.firstName}'s preferences`,
  ].filter((r): r is string => Boolean(r));

  // Opened from Swipe, someone you haven't decided on yet can be swiped here too.
  const fromSwipe = from === "swipe";
  const canSwipe =
    fromSwipe && !isSelf && !person.matched && !person.passed && !person.liked && person.decidable;
  const afterDecision = fromSwipe ? "/discover" : undefined;

  const page = (
    <>
      <div className="relative">
        <ul
          aria-label={`${person.firstName}'s photos`}
          // Several photos scroll sideways, so a sideways drag there isn't a swipe.
          data-no-swipe={person.photoIds.length > 1 ? "" : undefined}
          className="flex snap-x snap-mandatory overflow-x-auto"
        >
          {person.photoIds.map((id, i) => (
            <li key={id} className="bg-muted aspect-4/5 w-full shrink-0 snap-center">
              {/* Served by the authenticated /photos route, so not next/image (ADR 0019). */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/photos/${id}/large`}
                alt={`${person.firstName}, photo ${i + 1} of ${person.photoIds.length}`}
                loading={i === 0 ? "eager" : "lazy"}
                className="size-full object-cover"
              />
            </li>
          ))}
        </ul>
        <Link
          href={isSelf ? "/home" : "/discover"}
          aria-label={isSelf ? "Back to your profile" : "Back to Discover"}
          className="bg-inverse/40 text-fg-inverse absolute top-4 left-4 flex size-10 items-center justify-center rounded-full backdrop-blur"
        >
          <ChevronLeftIcon size={22} />
        </Link>
        {!isSelf && (
          <SafetyMenu
            userId={person.userId}
            name={person.firstName}
            matched={person.matched}
            after="discover"
            className="bg-inverse/40 text-fg-inverse absolute top-4 right-4 backdrop-blur"
          />
        )}
        {person.photoIds.length > 1 && (
          <p className="bg-inverse/40 text-fg-inverse absolute right-4 bottom-4 rounded-full px-2.5 py-1 text-xs font-semibold backdrop-blur">
            Swipe for {person.photoIds.length - 1} more
          </p>
        )}
      </div>

      <div className="flex flex-col gap-6 px-6 pt-6">
        <h1 className="text-heading-l text-fg font-semibold">
          {person.firstName}, {person.age}
          {person.isDemo && (
            <span className="bg-premium-subtle text-fg-premium ml-3 rounded-full px-2.5 py-1 align-middle text-xs font-semibold">
              Demo profile
            </span>
          )}
        </h1>
        {person.genderDetails.length > 0 && (
          <p className="text-body-s text-fg-muted -mt-4">{person.genderDetails.join(" · ")}</p>
        )}

        {person.bio && (
          <p className="text-body-m text-fg break-words whitespace-pre-line">{person.bio}</p>
        )}

        {!isSelf && (
          <section className="bg-brand-subtle flex flex-col gap-3 rounded-xl p-5">
            <h2 className="text-heading-s text-fg flex items-center gap-2 font-semibold">
              <SparklesIcon className="text-fg-brand" />
              Why you&rsquo;re seeing {person.firstName}
            </h2>
            <ul className="flex flex-col gap-2">
              {reasons.map((r) => (
                <li key={r} className="text-body-s text-fg flex gap-2">
                  <CheckIcon size={18} className="text-fg-brand mt-0.5 shrink-0" />
                  {r}
                </li>
              ))}
            </ul>
          </section>
        )}

        {chips.length > 0 && <ChipSection title="Lifestyle & values" items={chips} />}
        <ChipSection title="Interests" items={person.interests} highlight={shared} />
      </div>

      <div className="bg-canvas/90 sticky bottom-0 mt-8 flex justify-center px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
        {isSelf ? (
          <div className="flex w-full items-center justify-between gap-4">
            <p className="text-body-s text-fg-muted">This is how others see you.</p>
            <Link
              href="/home"
              className="bg-brand text-on-brand rounded-full px-6 py-3 font-semibold"
            >
              Done
            </Link>
          </div>
        ) : person.matched ? (
          <Link
            href={`/chat/${person.userId}`}
            className="bg-brand text-on-brand flex items-center gap-2 rounded-full px-6 py-3.5 font-semibold"
          >
            <MessageIcon size={18} /> Message {person.firstName}
          </Link>
        ) : person.passed ? (
          premium && person.decidable ? (
            <UndoPassButton userId={person.userId} name={person.firstName} />
          ) : (
            <p className="text-body-m text-fg-muted text-center">
              You passed on {person.firstName}.{" "}
              <Link href="/premium" className="text-fg-brand font-semibold underline">
                Undoing a pass comes with Premium.
              </Link>
            </p>
          )
        ) : person.liked ? (
          <p className="text-body-m text-fg-muted text-center">
            You liked {person.firstName}. If they like you back, you&rsquo;ll match.
          </p>
        ) : (
          <LikeButtons
            userId={person.userId}
            name={person.firstName}
            photoId={person.photoIds[0] ?? null}
            size="large"
            likesLeft={allowance.remaining}
            afterPass="/discover"
            afterLike={afterDecision}
          />
        )}
      </div>
    </>
  );

  return canSwipe ? (
    <SwipeableProfile
      userId={person.userId}
      name={person.firstName}
      photoId={person.photoIds[0] ?? null}
      canLike={allowance.remaining === null || allowance.remaining > 0}
    >
      {page}
    </SwipeableProfile>
  ) : (
    page
  );
}

function listOf(items: string[]): string {
  return items.length === 1 ? items[0] : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

function ChipSection({
  title,
  items,
  highlight = [],
}: {
  title: string;
  items: string[];
  highlight?: string[];
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-heading-s text-fg font-semibold">{title}</h2>
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => {
          const both = highlight.includes(item);
          return (
            <li
              key={item}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${both ? "border-border-brand bg-brand-subtle text-fg-brand" : "border-border bg-surface text-fg"}`}
            >
              {item}
              {both && <span className="sr-only"> (you share this)</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
