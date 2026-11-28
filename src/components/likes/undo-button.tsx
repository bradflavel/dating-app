"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CrownIcon, UndoIcon } from "@/components/icons";
import { rewind, undo } from "@/likes/actions";

const round =
  "bg-surface border-border flex size-11 items-center justify-center rounded-full border shadow-md disabled:opacity-40";

/**
 * Undo a pass (Premium, ADR 0029). In swipe, it brings back the last person passed on
 * and shows them next. Without Premium, the same button explains it and links there.
 */
export function RewindButton({ canUndo }: { canUndo: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!canUndo) {
    return (
      <Link
        href="/premium"
        aria-label="Undo your last pass (Premium)"
        className={`${round} relative`}
      >
        <UndoIcon size={20} className="text-fg-muted" />
        <CrownIcon size={14} className="text-premium absolute -top-1 -right-1" />
      </Link>
    );
  }
  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Undo your last pass"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await rewind();
            if (result.error) setError(result.error);
            else router.push(`/discover?first=${encodeURIComponent(result.userId ?? "")}`);
          })
        }
        className={`${round} text-fg-premium`}
      >
        <UndoIcon size={20} />
      </button>
      {error && (
        <p
          role="alert"
          className="text-fg-danger text-caption absolute top-full left-1/2 mt-1 w-40 -translate-x-1/2 text-center"
        >
          {error}
        </p>
      )}
    </div>
  );
}

/** "Undo pass" on a profile you passed on (Premium). */
export function UndoPassButton({ userId, name }: { userId: string; name: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await undo(userId);
            setError(result.error ?? null);
          })
        }
        className="border-border-strong text-fg bg-surface flex items-center gap-2 rounded-full border px-6 py-3 font-semibold disabled:opacity-60"
      >
        <UndoIcon size={18} />
        {pending ? "Undoing…" : `Undo your pass on ${name}`}
      </button>
      {error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {error}
        </p>
      )}
    </div>
  );
}
