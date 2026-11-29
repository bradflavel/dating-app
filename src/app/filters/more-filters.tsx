"use client";
import Link from "next/link";
import { InfoTip } from "@/components/ui/info-tip";
import { ChoiceChips } from "@/components/ui/choice-chips";
import {
  FILTER_FIELDS,
  FILTER_LABELS,
  FILTER_OPTIONS,
  SENSITIVE_FILTER_FIELDS,
  type FilterField,
} from "@/discovery/filter-fields";

export type FilterState = Record<FilterField, { values: string[]; dealbreaker: boolean }>;

/**
 * The deeper filters (Figma "v2 · Filters"): pick answers you're looking for, and switch
 * on "Dealbreaker" to hide everyone else. Fields you haven't answered yourself are
 * locked, because you can only filter on what you share (ADR 0021).
 */
export function MoreFilters({
  state,
  onChange,
  canFilter,
  myInterests,
  errors,
}: {
  state: FilterState;
  onChange: (field: FilterField, next: { values: string[]; dealbreaker: boolean }) => void;
  canFilter: Record<FilterField, boolean>;
  myInterests: { value: string; label: string }[];
  errors: Record<string, string>;
}) {
  return (
    <div className="flex flex-col gap-7">
      <h2 className="text-label-s text-fg-muted -mb-4 flex items-center gap-2 font-semibold">
        More filters
        <InfoTip id="dealbreaker-tip" label="About dealbreakers">
          People who match come first. Tick &ldquo;Dealbreaker&rdquo; to show only people who match,
          and people who don&rsquo;t won&rsquo;t see you either.
        </InfoTip>
      </h2>
      {FILTER_FIELDS.map((field) => {
        const options = field === "interests" ? myInterests : FILTER_OPTIONS[field];
        const current = state[field];
        const label = FILTER_LABELS[field];
        if (!canFilter[field]) {
          return (
            <section key={field} className="flex flex-col gap-1">
              <h2 className="text-label-s text-fg-muted font-semibold">{label}</h2>
              <p className="text-body-s text-fg-subtle">
                {SENSITIVE_FILTER_FIELDS.includes(field)
                  ? "To filter on this, show your own answer on your profile. Hidden answers are never used for matching."
                  : "To filter on this, add your own answer on your profile."}{" "}
                <Link
                  href={field === "interests" ? "/onboarding/interests" : "/onboarding/lifestyle"}
                  className="text-fg-brand font-semibold"
                >
                  Add it
                </Link>
              </p>
            </section>
          );
        }
        return (
          <section key={field} className="flex flex-col gap-1">
            <ChoiceChips
              multiple
              name={`filter.${field}`}
              legend={field === "interests" ? "Interests (from yours)" : label}
              options={options}
              value={current.values}
              onChange={(values) =>
                onChange(field, { values, dealbreaker: values.length > 0 && current.dealbreaker })
              }
              error={errors[field]}
            />
            <label className="text-body-s text-fg-muted mt-1 flex items-center gap-2 self-start has-disabled:opacity-50">
              <input
                type="checkbox"
                role="switch"
                name={`dealbreaker.${field}`}
                checked={current.dealbreaker}
                disabled={current.values.length === 0}
                onChange={(e) => onChange(field, { ...current, dealbreaker: e.target.checked })}
                className="accent-brand size-5"
              />
              Dealbreaker
            </label>
          </section>
        );
      })}
    </div>
  );
}
