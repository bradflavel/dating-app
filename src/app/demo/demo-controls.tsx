"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import {
  addCrowd,
  ageChats,
  createDemo,
  moreDemoLikes,
  removeCrowdAction,
  removeDemo,
  runSearchAlert,
  type DemoResult,
} from "@/demo/actions";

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
          if (window.confirm("Remove the demo profiles you made?")) run(removeDemo);
        }}
        className="border-border-strong text-fg bg-surface rounded-full border px-6 py-3 text-base font-semibold disabled:opacity-60"
      >
        Remove my demo profiles
      </button>
      <button
        type="button"
        disabled={pending || !canRemove}
        onClick={() => run(moreDemoLikes)}
        className="border-border-strong text-fg bg-surface rounded-full border px-6 py-3 text-base font-semibold disabled:opacity-60"
      >
        Make more demo people like me
      </button>
      <div className="border-border flex flex-col gap-2 border-t pt-4">
        <p className="text-body-s text-fg-muted">
          Chats close a week into someone&rsquo;s turn, with a reminder at day 3. To try that
          without waiting, move your demo chats 3 days back. Demo people reply to your first message
          only, so after that it&rsquo;s their turn.
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(ageChats)}
          className="border-border-strong text-fg bg-surface rounded-full border px-6 py-3 text-base font-semibold disabled:opacity-60"
        >
          Move my demo chats 3 days back
        </button>
      </div>
      <div className="border-border flex flex-col gap-2 border-t pt-4">
        <p className="text-body-s text-fg-muted">
          Saved-search alerts run once a day. To try one now, turn alerts on in Saved searches,
          create demo profiles, then check: the new demo people count as new.
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(runSearchAlert)}
          className="border-border-strong text-fg bg-surface rounded-full border px-6 py-3 text-base font-semibold disabled:opacity-60"
        >
          Check my search alert now
        </button>
      </div>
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

/** The load-test crowd (Phase 7e): previews only. */
export function CrowdControls({ size, max }: { size: number; max: number }) {
  const [result, setResult] = useState<DemoResult>({});
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<DemoResult>) =>
    startTransition(async () => setResult(await action()));

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        disabled={pending || size >= max}
        onClick={() => run(addCrowd)}
        className="bg-brand text-on-brand rounded-full px-6 py-3.5 text-base font-semibold disabled:opacity-60"
      >
        {pending ? "Working… (up to a minute)" : "Add 5,000 crowd people"}
      </button>
      <button
        type="button"
        disabled={pending || size === 0}
        onClick={() => {
          if (window.confirm("Remove the whole crowd?")) run(removeCrowdAction);
        }}
        className="border-border-strong text-fg bg-surface rounded-full border px-6 py-3 text-base font-semibold disabled:opacity-60"
      >
        Remove the crowd
      </button>
      <p role="status" className="text-body-s text-fg-muted min-h-5">
        {result.message ?? ""}
      </p>
      {result.error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {result.error}
        </p>
      )}
    </div>
  );
}
