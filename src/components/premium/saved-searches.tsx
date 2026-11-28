"use client";
import { useState, useTransition } from "react";
import { CheckIcon } from "@/components/icons";
import { applySearch, removeSearch, saveSearch, toggleAlerts } from "@/premium/actions";

type Search = { id: string; name: string; summary: string; inUse: boolean };
type Result = { error?: string; message?: string };

/** Saved searches and the new-people alert (ADR 0030). */
export function SavedSearches({
  searches,
  alerts,
  max,
}: {
  searches: Search[];
  alerts: boolean;
  max: number;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<Result>({});
  const [name, setName] = useState("");
  // Switches straight away; goes back if saving fails.
  const [alertsShown, setAlertsShown] = useState(alerts);
  const run = (action: () => Promise<Result>, after?: () => void) =>
    startTransition(async () => {
      setResult({});
      const r = await action();
      setResult(r);
      if (!r.error) after?.();
    });

  return (
    <div className="flex flex-col gap-6">
      <label className="bg-surface border-border flex items-start gap-4 rounded-xl border p-5">
        <input
          type="checkbox"
          checked={alertsShown}
          disabled={pending}
          onChange={(e) => {
            const on = e.target.checked;
            setAlertsShown(on);
            startTransition(async () => {
              setResult({});
              const r = await toggleAlerts(on);
              if (r.error) {
                setAlertsShown(!on);
                setResult(r);
              }
            });
          }}
          className="accent-brand mt-1 size-5 shrink-0"
        />
        <span className="flex flex-col gap-1">
          <span className="text-body-m text-fg font-semibold">
            Tell me when new people fit my search
          </span>
          <span className="text-body-s text-fg-muted">
            Once a day, a notification says how many new people fit the search you&rsquo;re using.
            It never names anyone.
          </span>
        </span>
      </label>

      {(result.error || result.message) && (
        <p
          role={result.error ? "alert" : "status"}
          className={`text-body-s rounded-xl p-4 ${result.error ? "text-fg-danger bg-subtle" : "bg-success-subtle text-fg"}`}
        >
          {result.error ?? result.message}
        </p>
      )}

      <section className="flex flex-col gap-3" aria-labelledby="saved-heading">
        <h2 id="saved-heading" className="text-heading-s text-fg font-semibold">
          Your searches
        </h2>
        {searches.length > 0 && !searches.some((s) => s.inUse) && (
          <p className="text-body-s text-fg-muted">
            Your filters have changed since you saved these, so none is in use right now.
          </p>
        )}
        {searches.length === 0 ? (
          <p className="text-body-s text-fg-muted">
            Nothing saved yet. Set your filters, then save them here to switch back in one tap.
          </p>
        ) : (
          <ul className="bg-surface border-border divide-border divide-y overflow-hidden rounded-xl border">
            {searches.map((s) => (
              <li
                key={s.id}
                aria-current={s.inUse ? "true" : undefined}
                className={`flex items-center gap-3 px-5 py-4 ${s.inUse ? "bg-brand-subtle" : ""}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="text-body-m text-fg block font-semibold">{s.name}</span>
                  <span className="text-body-s text-fg-muted">{s.summary}</span>
                </span>
                {s.inUse ? (
                  <span className="text-fg-brand flex items-center gap-1 px-2 text-sm font-semibold">
                    <CheckIcon size={16} />
                    In use
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => applySearch(s.id))}
                    className="bg-brand text-on-brand rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60"
                  >
                    Use
                  </button>
                )}
                <button
                  type="button"
                  disabled={pending}
                  aria-label={`Delete ${s.name}`}
                  onClick={() => run(() => removeSearch(s.id))}
                  className="text-fg-muted px-2 py-2 text-sm font-semibold disabled:opacity-60"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => saveSearch(name),
            () => setName(""),
          );
        }}
      >
        <label htmlFor="search-name" className="text-body-m text-fg font-semibold">
          Save my current filters
        </label>
        <p className="text-body-s text-fg-muted">
          Up to {max} searches. Using a name you already have updates that search.
        </p>
        <div className="flex gap-2">
          <input
            id="search-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            placeholder="e.g. Weekend in town"
            className="bg-muted text-fg min-w-0 flex-1 rounded-xl px-4 py-3"
          />
          <button
            type="submit"
            disabled={pending || name.trim().length === 0}
            className="bg-brand text-on-brand rounded-full px-5 py-3 font-semibold disabled:opacity-60"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
