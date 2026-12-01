"use client";
import { useRef, useState, type MouseEvent, type PointerEvent } from "react";

/** How far, in pixels, something has to be dragged to count as a decision. */
const DECIDE_AT = 110;

/**
 * Drag right to like, left to pass (Phase 4d). Shared by the swipe card and by a full
 * profile opened from Swipe. Only a mostly sideways drag counts, so scrolling still works,
 * and drags that start inside an element marked `data-no-swipe` (a photo carousel) are left
 * to it.
 */
export function useSwipe({
  pending,
  error,
  canLike,
  onLike,
  onPass,
  tilt = true,
}: {
  /** Cards tilt as they're dragged; a whole page just slides. */
  tilt?: boolean;
  pending: boolean;
  error: string | null;
  canLike: boolean;
  onLike: () => void;
  onPass: () => void;
}) {
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<"left" | "right" | null>(null);
  // While a finger is down it follows exactly; otherwise it animates.
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const dragged = useRef(false);

  function decide(direction: "left" | "right") {
    if (pending) return;
    if (direction === "right" && !canLike) return setDx(0);
    setLeaving(direction);
    if (direction === "right") onLike();
    else onPass();
  }

  const handlers = {
    onPointerDown: (e: PointerEvent) => {
      if (pending || leaving) return;
      if ((e.target as Element).closest("[data-no-swipe]")) return;
      start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      dragged.current = false;
    },
    onPointerMove: (e: PointerEvent) => {
      const s = start.current;
      if (!s || s.id !== e.pointerId) return;
      const x = e.clientX - s.x;
      if (!dragged.current && Math.abs(x) > 8 && Math.abs(x) > Math.abs(e.clientY - s.y)) {
        dragged.current = true;
        setDragging(true);
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }
      if (dragged.current) setDx(x);
    },
    onPointerUp: () => {
      start.current = null;
      setDragging(false);
      if (!dragged.current) return;
      if (dx > DECIDE_AT) decide("right");
      else if (dx < -DECIDE_AT) decide("left");
      else setDx(0);
    },
    onClickCapture: (e: MouseEvent) => {
      // A drag that ends over a link shouldn't follow it.
      if (dragged.current) e.preventDefault();
    },
  };

  // A failed like or pass (say, no likes left) puts it back.
  const offset = error ? 0 : leaving ? (leaving === "right" ? 600 : -600) : dx;
  return {
    decide,
    leaving,
    handlers: { ...handlers, onPointerCancel: handlers.onPointerUp },
    style: { transform: `translateX(${offset}px)${tilt ? ` rotate(${offset / 20}deg)` : ""}` },
    animating: !dragging,
    hint: offset > 40 ? ("like" as const) : offset < -40 ? ("pass" as const) : null,
  };
}

/** The "Like" or "Pass" stamp shown while dragging. */
export function swipeStampClass(hint: "like" | "pass") {
  return `rounded-lg border-2 px-3 py-1 text-lg font-bold tracking-wide uppercase ${hint === "like" ? "border-brand text-fg-brand bg-surface/90 -rotate-12" : "border-border-strong text-fg-muted bg-surface/90 rotate-12"}`;
}
