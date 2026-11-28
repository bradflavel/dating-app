"use client";
import { useState, useTransition } from "react";
import { CheckIcon } from "@/components/icons";
import { chooseTravelCity, endTravel } from "@/premium/actions";

type City = { key: string; label: string };

/** Choosing a travel city, or going home (ADR 0029). */
export function TravelPicker({
  groups,
  current,
}: {
  groups: { title: string; cities: City[] }[];
  current: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      setError(null);
      const result = await action();
      setError(result.error ?? null);
    });

  return (
    <div className="flex flex-col gap-5">
      {current && (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(endTravel)}
          className="border-border-strong text-fg bg-surface w-full rounded-full border px-6 py-3.5 text-base font-semibold disabled:opacity-60"
        >
          Go home: search where you live
        </button>
      )}
      {error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {error}
        </p>
      )}
      {groups.map((group) => (
        <section key={group.title} className="flex flex-col gap-2" aria-label={group.title}>
          <h2 className="text-label-s text-fg-muted font-semibold">{group.title}</h2>
          <ul className="bg-surface border-border divide-border divide-y rounded-xl border">
            {group.cities.map((city) => {
              const selected = city.key === current;
              return (
                <li key={city.key}>
                  <button
                    type="button"
                    disabled={pending || selected}
                    aria-pressed={selected}
                    onClick={() => run(() => chooseTravelCity(city.key))}
                    className={`flex w-full items-center justify-between px-5 py-3.5 text-left text-base font-semibold ${selected ? "text-fg-brand" : "text-fg"} disabled:cursor-default`}
                  >
                    {city.label}
                    {selected && <CheckIcon size={18} />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
