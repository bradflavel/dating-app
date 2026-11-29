import Link from "next/link";
import { HeartIcon, SparklesIcon } from "@/components/icons";
import { LikeButtons } from "@/components/likes/like-buttons";
import type { DiscoverPerson } from "@/discovery/data";

/** How people appear in Discover's list and grid, and in "Likes you". */

export function reasonLine(p: DiscoverPerson): string {
  const n = p.sharedInterests.length;
  if (n === 0) {
    if (p.likedYou) return "Liked you";
    return p.fitsTheirPreferences ? "You fit their preferences" : "Outside their preferences";
  }
  const some = p.sharedInterests.slice(0, 2).join(", ");
  return `${n} shared interest${n === 1 ? "" : "s"} · ${some}${n > 2 ? "…" : ""}`;
}

export function PersonCard({
  person: p,
  likesLeft,
}: {
  person: DiscoverPerson;
  likesLeft: number | null;
}) {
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
          <p className="text-body-s text-fg-muted">
            {p.distance}
            {p.visiting && ` · Visiting ${p.visiting}`}
          </p>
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
export function GridTile({ person: p }: { person: DiscoverPerson }) {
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
        <span className="text-caption opacity-90">
          {p.visiting ? `Visiting ${p.visiting}` : p.distance}
        </span>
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
