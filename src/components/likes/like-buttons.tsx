"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { HeartIcon, XIcon } from "@/components/icons";
import { like, pass, type LikeResult } from "@/likes/actions";

/**
 * Pass and like (Figma "Discover" cards and "Profile detail"). A like that's returned goes
 * to the Matches tab to celebrate; anything else updates the page in place.
 */
export function LikeButtons({
  userId,
  name,
  size = "card",
  likesLeft,
  afterPass,
}: {
  userId: string;
  name: string;
  size?: "card" | "large";
  likesLeft: number;
  /** Where to go after passing (profile pages go back to Discover). */
  afterPass?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<LikeResult>, next: (r: LikeResult) => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else next(result);
    });
  }

  const big = size === "large";
  const button = `flex items-center justify-center rounded-full transition-opacity disabled:opacity-40 ${big ? "size-16 shadow-md" : "size-11"}`;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className={`flex ${big ? "gap-6" : "gap-2"}`}>
        <button
          type="button"
          aria-label={`Pass on ${name}`}
          disabled={pending}
          onClick={() =>
            run(
              () => pass(userId),
              () => afterPass && router.push(afterPass),
            )
          }
          className={`${button} bg-subtle text-fg-muted`}
        >
          <XIcon size={big ? 26 : 20} />
        </button>
        <button
          type="button"
          aria-label={`Like ${name}`}
          disabled={pending || likesLeft <= 0}
          onClick={() =>
            run(
              () => like(userId),
              (r) => r.matched && router.push(`/matches?new=${encodeURIComponent(userId)}`),
            )
          }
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
    </div>
  );
}
