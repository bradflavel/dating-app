"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { createDemo, removeDemo, type DemoResult } from "@/demo/actions";

export function DemoControls({ canCreate, canRemove }: { canCreate: boolean; canRemove: boolean }) {
  const [result, setResult] = useState<DemoResult>({});
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<DemoResult>) =>
    startTransition(async () => setResult(await action()));

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        disabled={pending || !canCreate}
        onClick={() => run(createDemo)}
        className="bg-brand text-on-brand rounded-full px-6 py-3.5 text-base font-semibold disabled:opacity-60"
      >
        {pending ? "Working…" : "Create demo profiles"}
      </button>
      <button
        type="button"
        disabled={pending || !canRemove}
        onClick={() => {
          if (window.confirm("Remove every demo profile?")) run(removeDemo);
        }}
        className="border-border-strong text-fg bg-surface rounded-full border px-6 py-3 text-base font-semibold disabled:opacity-60"
      >
        Remove all demo profiles
      </button>
      <p role="status" className="text-body-s text-fg-muted min-h-5">
        {result.message ?? ""}
      </p>
      {result.error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {result.error}
        </p>
      )}
      {result.message && (
        <Link href="/discover" className="text-fg-brand text-body-m font-semibold">
          Go to Discover
        </Link>
      )}
    </div>
  );
}
