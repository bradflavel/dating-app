"use client";
import { useState, useTransition } from "react";
import { unblock } from "@/safety/actions";

export function UnblockButton({ userId, name }: { userId: string; name: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        aria-label={`Unblock ${name}`}
        onClick={() =>
          startTransition(async () => {
            const result = await unblock(userId);
            setError(result.error ?? null);
          })
        }
        className="border-border text-fg rounded-full border px-3.5 py-1.5 text-sm font-semibold disabled:opacity-60"
      >
        {pending ? "…" : "Unblock"}
      </button>
      {error && (
        <p role="alert" className="text-fg-danger text-caption">
          {error}
        </p>
      )}
    </div>
  );
}
