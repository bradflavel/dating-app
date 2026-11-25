"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { sayBusy } from "@/chat/actions";

/**
 * The gentle nudge above the message box (ADR 0014, ADR 0025). Only shown when there's
 * something to say: it's been a few days on your turn, you said you're busy, or they did.
 */
export function TurnBanner({
  otherId,
  name,
  state,
  daysLeft,
  daysWaiting,
  canSayBusy,
}: {
  otherId: string;
  name: string;
  state: "nudge" | "i-am-busy" | "they-are-busy";
  daysLeft: number;
  daysWaiting: number;
  canSayBusy: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const closes = daysLeft <= 1 ? "within a day" : `in ${daysLeft} days`;

  if (state === "they-are-busy") {
    return (
      <p className="bg-subtle text-body-s text-fg-muted rounded-xl px-4 py-3">
        {name} is busy this week and will reply when they can.
      </p>
    );
  }
  if (state === "i-am-busy") {
    return (
      <p className="bg-subtle text-body-s text-fg-muted rounded-xl px-4 py-3">
        You told {name} you&rsquo;re busy. This chat closes {closes} if you don&rsquo;t reply.
      </p>
    );
  }
  return (
    <div
      role="status"
      className="bg-premium-subtle text-fg flex flex-col gap-2.5 rounded-xl px-4 py-3"
    >
      <p className="text-body-s">
        <span className="font-semibold">
          {name} has been waiting {daysWaiting} days.
        </span>{" "}
        Reply, say you&rsquo;re busy, or close politely. Otherwise this chat closes {closes} and{" "}
        {name} is told.
      </p>
      <div className="flex flex-wrap gap-2">
        {canSayBusy && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await sayBusy(otherId);
                setError(result.error ?? null);
              })
            }
            className="bg-surface border-border text-fg rounded-full border px-3.5 py-1.5 text-sm font-semibold disabled:opacity-60"
          >
            {pending ? "…" : "I'm busy this week"}
          </button>
        )}
        <Link
          href={`/chat/${otherId}/close`}
          className="bg-surface border-border text-fg rounded-full border px-3.5 py-1.5 text-sm font-semibold"
        >
          Close politely
        </Link>
      </div>
      {error && (
        <p role="alert" className="text-fg-danger text-caption">
          {error}
        </p>
      )}
    </div>
  );
}
