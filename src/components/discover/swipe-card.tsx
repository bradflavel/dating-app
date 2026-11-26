"use client";
import Link from "next/link";
import { useRef, useState, type PointerEvent } from "react";
import { HeartIcon, SparklesIcon, XIcon } from "@/components/icons";
import { useLikeActions } from "@/components/likes/like-buttons";
import { MatchDialog } from "@/components/likes/match-dialog";
import { RewindButton } from "@/components/likes/undo-button";

/** How far, in pixels, a card has to be dragged to count as a decision. */
const DECIDE_AT = 110;

/**
 * One person at a time (Phase 4d): drag right to like, left to pass, or use the buttons,
 * which do the same thing for anyone who can't or doesn't want to drag. Tapping the photo
 * opens the full profile.
 */
export function SwipeCard({
  userId,
  name,
  age,
  distance,
  reason,
  photoId,
  isDemo,
  likesLeft,
  visiting,
  canUndo,
}: {
  userId: string;
  name: string;
  age: number;
  distance: string;
  reason: string;
  photoId: string | null;
  isDemo: boolean;
  /** Null means unlimited (Premium). */
  likesLeft: number | null;
  /** The city they're visiting in travel mode. */
  visiting: string | null;
  /** Premium: the undo button brings back the last pass. */
  canUndo: boolean;
}) {
  const { pending, error, matched, doLike, doPass, closeMatch } = useLikeActions({ userId });
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<"left" | "right" | null>(null);
  // While a finger is on the card it follows exactly; otherwise it animates.
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const dragged = useRef(false);
  const canLike = likesLeft === null || likesLeft > 0;

  function decide(direction: "left" | "right") {
    if (pending) return;
    if (direction === "right" && !canLike) return setDx(0);
    setLeaving(direction);
    if (direction === "right") doLike();
    else doPass();
  }

  const onDown = (e: PointerEvent) => {
    if (pending || leaving) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    dragged.current = false;
  };
  const onMove = (e: PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const x = e.clientX - s.x;
    // Only a mostly sideways drag moves the card, so scrolling the page still works.
    if (!dragged.current && Math.abs(x) > 8 && Math.abs(x) > Math.abs(e.clientY - s.y)) {
      dragged.current = true;
      setDragging(true);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    if (dragged.current) setDx(x);
  };
  const onUp = () => {
    start.current = null;
    setDragging(false);
    if (!dragged.current) return;
    if (dx > DECIDE_AT) decide("right");
    else if (dx < -DECIDE_AT) decide("left");
    else setDx(0);
  };

  // A failed like or pass (say, no likes left) puts the card back.
  const offset = error ? 0 : leaving ? (leaving === "right" ? 600 : -600) : dx;
  const hint = offset > 40 ? "like" : offset < -40 ? "pass" : null;

  return (
    // Clipped at the screen edges, so a card flying away never widens the page (which
    // would push the match pop-up off screen).
    <div className="-mx-4 flex flex-col items-center gap-3 overflow-x-clip px-4 py-1">
      <div
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onClickCapture={(e) => {
          // A drag that ends over the photo shouldn't open the profile.
          if (dragged.current) e.preventDefault();
        }}
        style={{ transform: `translateX(${offset}px) rotate(${offset / 20}deg)` }}
        className={`bg-surface border-border relative w-full touch-pan-y overflow-hidden rounded-2xl border shadow-md select-none ${dragging ? "" : "motion-safe:transition-transform motion-safe:duration-300"}`}
      >
        {/* Sized to the screen, with the details over the photo, so the buttons below are
            always in view without scrolling. */}
        <Link
          href={`/people/${userId}`}
          draggable={false}
          className="bg-muted relative block h-[max(14rem,calc(100dvh-27rem))] w-full"
        >
          {photoId && (
            // Served by the authenticated /photos route, so not next/image (ADR 0019).
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/photos/${photoId}/large`}
              alt=""
              draggable={false}
              className="size-full object-cover"
            />
          )}
          <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-linear-to-t from-black/75 via-black/40 to-transparent px-4 pt-12 pb-3 text-white">
            <span className="text-heading-m font-semibold">
              {name}, {age}
              {isDemo && <span className="text-sm font-semibold opacity-80"> · Demo</span>}
            </span>
            <span className="text-body-s opacity-90">
              {distance}
              {visiting && ` · Visiting ${visiting}`}
            </span>
            <span className="text-body-s flex gap-1.5">
              <SparklesIcon size={16} className="mt-0.5 shrink-0" />
              <span>{reason}</span>
            </span>
          </span>
        </Link>
        {hint && (
          <span
            aria-hidden
            className={`absolute top-5 rounded-lg border-2 px-3 py-1 text-lg font-bold tracking-wide uppercase ${hint === "like" ? "border-brand text-fg-brand bg-surface/90 left-5 -rotate-12" : "border-border-strong text-fg-muted bg-surface/90 right-5 rotate-12"}`}
          >
            {hint === "like" ? "Like" : "Pass"}
          </span>
        )}
      </div>

      <div className="flex items-center gap-6">
        <RewindButton canUndo={canUndo} />
        <button
          type="button"
          aria-label={`Pass on ${name}`}
          disabled={pending || leaving !== null}
          onClick={() => decide("left")}
          className="bg-surface border-border text-fg-muted flex size-14 items-center justify-center rounded-full border shadow-md disabled:opacity-40"
        >
          <XIcon size={26} />
        </button>
        <button
          type="button"
          aria-label={`Like ${name}`}
          disabled={pending || leaving !== null || !canLike}
          onClick={() => decide("right")}
          className="bg-brand text-on-brand flex size-14 items-center justify-center rounded-full shadow-md disabled:opacity-40"
        >
          <HeartIcon size={28} />
        </button>
        {/* Balances the undo button, so pass and like stay centred. */}
        <span aria-hidden className="size-11" />
      </div>
      {error && (
        <p role="alert" className="text-fg-danger text-body-s text-center">
          {error}
        </p>
      )}
      {matched && (
        <MatchDialog userId={userId} name={name} photoId={photoId} onClose={closeMatch} />
      )}
    </div>
  );
}
