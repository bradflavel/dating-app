"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { HeartIcon } from "@/components/icons";

/**
 * "It's a match" (Figma "07 It's a match"), shown over whatever page you liked from, so a
 * match doesn't pull you out of browsing. A native <dialog> opened with showModal() gives
 * a dimmed, inert background, focus inside the dialog, and Escape to close for free.
 */
export function MatchDialog({
  userId,
  name,
  photoId,
  onClose,
}: {
  userId: string;
  name: string;
  photoId: string | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="match-title"
      className="bg-surface text-fg m-auto w-[min(22rem,calc(100%-2rem))] rounded-2xl p-0 shadow-xl backdrop:bg-black/60"
    >
      <div className="flex flex-col items-center gap-4 p-6 text-center">
        <div className="relative">
          {photoId ? (
            // Served by the authenticated /photos route, so not next/image (ADR 0019).
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/photos/${photoId}/thumb`}
              alt=""
              className="bg-muted size-28 rounded-full object-cover"
            />
          ) : (
            <div className="bg-muted size-28 rounded-full" />
          )}
          <span className="bg-brand text-on-brand absolute -right-1 -bottom-1 flex size-10 items-center justify-center rounded-full">
            <HeartIcon size={20} />
          </span>
        </div>
        <h2 id="match-title" className="font-display text-display-l font-semibold">
          It&rsquo;s a match
        </h2>
        <p className="text-body-m text-fg-muted">
          You and {name} like each other. Messaging is coming soon.
        </p>
        <div className="flex w-full flex-col gap-2 pt-2">
          <Link
            href={`/people/${userId}`}
            className="bg-brand text-on-brand rounded-full px-6 py-3 text-base font-semibold"
          >
            View profile
          </Link>
          <button
            type="button"
            autoFocus
            onClick={() => ref.current?.close()}
            className="text-fg rounded-full px-6 py-3 text-base font-semibold"
          >
            Keep browsing
          </button>
        </div>
      </div>
    </dialog>
  );
}
