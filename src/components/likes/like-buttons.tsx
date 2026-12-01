"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { HeartIcon, XIcon } from "@/components/icons";
import { like, pass, type LikeResult } from "@/likes/actions";
import { MatchDialog } from "./match-dialog";

/**
 * Pass and like (Figma "Discover" cards and "Profile detail"). A match opens the
 * "It's a match" pop-up over the current page; anything else updates the page in place.
 */
/**
 * Liking and passing on one person, shared by the buttons and the swipe card. A match
 * opens the "It's a match" pop-up over the current page; anything else updates the page
 * in place.
 */
export function useLikeActions({
  userId,
  afterPass,
  afterLike,
}: {
  userId: string;
  afterPass?: string;
  /** Where to go after liking; after a match, once the pop-up is closed. */
  afterLike?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [matched, setMatched] = useState(false);

  function run(action: () => Promise<LikeResult>, next: (r: LikeResult) => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else next(result);
    });
  }

  return {
    pending,
    error,
    matched,
    doLike: () =>
      run(
        () => like(userId),
        (r) => {
          if (r.matched) setMatched(true);
          else if (afterLike) router.push(afterLike);
        },
      ),
    doPass: () =>
      run(
        () => pass(userId),
        () => afterPass && router.push(afterPass),
      ),
    closeMatch: () => {
      setMatched(false);
      if (afterLike) router.push(afterLike);
      else router.refresh();
    },
  };
}

export function LikeButtons({
  userId,
  name,
  photoId,
  size = "card",
  likesLeft,
  afterPass,
  afterLike,
}: {
  userId: string;
  name: string;
  photoId: string | null;
  size?: "card" | "large";
  /** Null means unlimited (Premium). */
  likesLeft: number | null;
  /** Where to go after passing (profile pages go back to Discover). */
  afterPass?: string;
  afterLike?: string;
}) {
  const { pending, error, matched, doLike, doPass, closeMatch } = useLikeActions({
    userId,
    afterPass,
    afterLike,
  });

  const big = size === "large";
  const button = `flex items-center justify-center rounded-full transition-opacity disabled:opacity-40 ${big ? "size-16 shadow-md" : "size-11"}`;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className={`flex ${big ? "gap-6" : "gap-2"}`}>
        <button
          type="button"
          aria-label={`Pass on ${name}`}
          disabled={pending}
          onClick={doPass}
          className={`${button} bg-subtle text-fg-muted`}
        >
          <XIcon size={big ? 26 : 20} />
        </button>
        <button
          type="button"
          aria-label={`Like ${name}`}
          disabled={pending || likesLeft === 0}
          onClick={doLike}
          className={`${button} bg-brand text-on-brand`}
        >
          <HeartIcon size={big ? 28 : 20} />
        </button>
      </div>
      {error && (
        <p role="alert" className="text-fg-danger text-body-s max-w-56 text-right">
          {error}
        </p>
      )}
      {matched && (
        <MatchDialog userId={userId} name={name} photoId={photoId} onClose={closeMatch} />
      )}
    </div>
  );
}
