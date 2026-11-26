"use client";
import { useOptimistic, useTransition } from "react";
import { chooseView } from "@/discovery/actions";
import { DISCOVER_VIEWS, type DiscoverView } from "@/discovery/options";

/** List, Grid or Swipe. Switches straight away; the choice is saved to the account. */
export function ViewSwitch({ view }: { view: DiscoverView }) {
  const [shown, setShown] = useOptimistic(view);
  const [, startTransition] = useTransition();
  return (
    <div role="radiogroup" aria-label="View" className="bg-subtle flex w-full rounded-full p-1">
      {DISCOVER_VIEWS.map((v) => (
        <button
          key={v.value}
          type="button"
          role="radio"
          aria-checked={shown === v.value}
          onClick={() =>
            startTransition(async () => {
              setShown(v.value);
              await chooseView(v.value);
            })
          }
          className={`flex-1 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${shown === v.value ? "bg-surface text-fg shadow-sm" : "text-fg-muted"}`}
        >
          {v.label}
        </button>
      ))}
    </div>
  );
}
