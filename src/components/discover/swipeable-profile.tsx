"use client";
import type { ReactNode } from "react";
import { useLikeActions } from "@/components/likes/like-buttons";
import { MatchDialog } from "@/components/likes/match-dialog";
import { swipeStampClass, useSwipe } from "./use-swipe";

/**
 * A full profile opened from Swipe: drag right to like, left to pass, like the card it came
 * from, then back to the next card. Photos still scroll sideways (their carousel is marked
 * `data-no-swipe`), and the page still scrolls up and down.
 */
export function SwipeableProfile({
  userId,
  name,
  photoId,
  canLike,
  children,
}: {
  userId: string;
  name: string;
  photoId: string | null;
  canLike: boolean;
  children: ReactNode;
}) {
  const { pending, error, matched, doLike, doPass, closeMatch } = useLikeActions({
    userId,
    afterLike: "/discover",
    afterPass: "/discover",
  });
  const { handlers, style, animating, hint } = useSwipe({
    pending,
    error,
    canLike,
    onLike: doLike,
    onPass: doPass,
    tilt: false,
  });

  return (
    // Clipped at the screen edges, so the page never widens while it's dragged.
    <div className="overflow-x-clip">
      <div
        {...handlers}
        style={style}
        className={`touch-pan-y select-none ${animating ? "motion-safe:transition-transform motion-safe:duration-300" : ""}`}
      >
        {children}
      </div>
      {hint && (
        <span
          aria-hidden
          className={`fixed top-24 z-10 ${hint === "like" ? "left-6" : "right-6"} ${swipeStampClass(hint)}`}
        >
          {hint === "like" ? "Like" : "Pass"}
        </span>
      )}
      {error && (
        <p
          role="alert"
          className="bg-surface text-fg-danger text-body-s fixed inset-x-6 top-6 z-10 rounded-lg p-3 text-center shadow-md"
        >
          {error}
        </p>
      )}
      {matched && (
        <MatchDialog userId={userId} name={name} photoId={photoId} onClose={closeMatch} />
      )}
    </div>
  );
}
