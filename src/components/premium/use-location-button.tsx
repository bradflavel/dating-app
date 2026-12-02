"use client";
import { useState, useTransition } from "react";
import { endTravel } from "@/premium/actions";

/** Switches Discover back to your current location, ending travel (ADR 0039). */
export function UseLocationButton() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await endTravel();
            setError(result.error ?? null);
          })
        }
        className="border-border-strong text-fg bg-surface rounded-full border px-4 py-1.5 text-sm font-semibold disabled:opacity-60"
      >
        {pending ? "…" : "Use"}
      </button>
      {error && (
        <span role="alert" className="text-fg-danger text-caption">
          {error}
        </span>
      )}
    </span>
  );
}
