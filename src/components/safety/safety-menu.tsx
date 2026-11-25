"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { BanIcon, FlagIcon, HandWaveIcon, HeartOffIcon, MoreIcon } from "@/components/icons";
import { block, unmatch } from "@/safety/actions";

type Confirming = "block" | "unmatch" | null;

/**
 * Safety options for a person (ADR 0024): report, block and, for matches, unmatch. Shown
 * as a sheet from a "More options" button on profiles and in chat. Block and unmatch ask
 * first, and say what will happen.
 */
export function SafetyMenu({
  userId,
  name,
  matched,
  after,
  closeHref,
  className = "",
}: {
  userId: string;
  name: string;
  matched: boolean;
  /** Where to go once they're gone from this page. */
  after: "chats" | "discover";
  /** In a chat that has started: a link to close it politely (ADR 0025). */
  closeHref?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // A modal dialog makes the page behind it inert; close it if this page is left (Next
  // keeps the old page alive, hidden).
  useEffect(() => {
    const dialog = ref.current;
    return () => dialog?.close();
  }, []);

  function open() {
    setConfirming(null);
    setError(null);
    ref.current?.showModal();
  }

  function confirm() {
    const action = confirming === "block" ? block : unmatch;
    startTransition(async () => {
      const result = await action(userId, after);
      if (result?.error) setError(result.error);
    });
  }

  const row =
    "text-fg hover:bg-subtle flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left text-base font-semibold";

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label={`More options for ${name}`}
        aria-haspopup="dialog"
        className={`flex size-10 items-center justify-center rounded-full ${className}`}
      >
        <MoreIcon size={22} />
      </button>
      <dialog
        ref={ref}
        aria-label={`Options for ${name}`}
        className="bg-surface text-fg mx-auto mt-auto mb-0 w-full max-w-md rounded-t-2xl p-0 shadow-xl backdrop:bg-black/50"
      >
        <div className="flex flex-col gap-1 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {confirming ? (
            <div className="flex flex-col gap-3 p-3">
              <h2 className="text-heading-s font-semibold">
                {confirming === "block" ? `Block ${name}?` : `Unmatch with ${name}?`}
              </h2>
              <p className="text-body-m text-fg-muted">
                {confirming === "block"
                  ? `You won't see each other anywhere in the app, and any match and chat ends. ${name} isn't told. You can unblock them later in Safety.`
                  : `Your chat ends for both of you and ${name} leaves your Discover list. They aren't told why.`}
              </p>
              {error && (
                <p role="alert" className="text-fg-danger text-body-s">
                  {error}
                </p>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirming(null)}
                  className="border-border text-fg flex-1 rounded-full border px-4 py-3 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirm}
                  disabled={pending}
                  className="bg-brand text-on-brand flex-1 rounded-full px-4 py-3 font-semibold disabled:opacity-60"
                >
                  {pending ? "One moment…" : confirming === "block" ? "Block" : "Unmatch"}
                </button>
              </div>
            </div>
          ) : (
            <>
              {closeHref && (
                <Link href={closeHref} onClick={() => ref.current?.close()} className={row}>
                  <HandWaveIcon className="text-fg-muted" /> Close politely
                </Link>
              )}
              <Link href={`/report/${userId}`} onClick={() => ref.current?.close()} className={row}>
                <FlagIcon className="text-fg-danger" /> Report {name}
              </Link>
              <button type="button" onClick={() => setConfirming("block")} className={row}>
                <BanIcon className="text-fg-danger" /> Block {name}
              </button>
              {matched && (
                <button type="button" onClick={() => setConfirming("unmatch")} className={row}>
                  <HeartOffIcon className="text-fg-muted" /> Unmatch
                </button>
              )}
              <button
                type="button"
                onClick={() => ref.current?.close()}
                className="text-fg-muted mt-1 rounded-xl px-4 py-3 text-base font-semibold"
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
