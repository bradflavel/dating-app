"use client";
import { useState } from "react";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/components/ui/use-form-action";
import { submitFilters } from "@/discovery/actions";
import { AGE_FILTER, DISTANCE_STEPS_KM } from "@/discovery/options";
import type { FilterField } from "@/discovery/filter-fields";
import type { FormState } from "@/profile/actions";
import { SHOW_ME } from "@/profile/options";
import { MoreFilters, type FilterState } from "./more-filters";

type Defaults = {
  showMe: string;
  ageMin: number;
  ageMax: number;
  maxDistanceKm: number;
  hideLiked: boolean;
  showPassed: boolean;
};

const AGES = Array.from(
  { length: AGE_FILTER.max - AGE_FILTER.min + 1 },
  (_, i) => AGE_FILTER.min + i,
);
const DISTANCES = DISTANCE_STEPS_KM.map((d) => ({ value: String(d), label: `${d} km` }));

export function FiltersForm({
  defaults,
  more,
}: {
  defaults: Defaults;
  more: {
    initial: FilterState;
    canFilter: Record<FilterField, boolean>;
    myInterests: { value: string; label: string }[];
  };
}) {
  const [filters, setFilters] = useState<FilterState>(more.initial);
  const { state, pending, onSubmit } = useFormAction<FormState>(submitFilters, {});
  const [showMe, setShowMe] = useState<string | null>(defaults.showMe);
  const [ageMin, setAgeMin] = useState(defaults.ageMin);
  const [ageMax, setAgeMax] = useState(defaults.ageMax);
  const [distance, setDistance] = useState<string | null>(String(defaults.maxDistanceKm));
  const e = state.errors ?? {};
  // Field errors show beside their fields, which may be scrolled out of view.
  const fieldErrors = Object.keys(e).filter((k) => k !== "form").length;

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-7" noValidate>
      <ChoiceChips
        name="showMe"
        legend="Show me"
        options={SHOW_ME}
        value={showMe}
        onChange={setShowMe}
        error={e.showMe}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="text-label-s text-fg-muted mb-2 font-semibold">Age</legend>
        <div className="flex items-center gap-3">
          <AgeSelect label="Youngest" name="ageMin" value={ageMin} onChange={setAgeMin} />
          <span className="text-fg-muted" aria-hidden>
            to
          </span>
          <AgeSelect label="Oldest" name="ageMax" value={ageMax} onChange={setAgeMax} />
        </div>
        {(e.ageMin || e.ageMax) && (
          <p role="alert" className="text-fg-danger text-body-s">
            {e.ageMin ?? e.ageMax}
          </p>
        )}
      </fieldset>

      <ChoiceChips
        name="maxDistanceKm"
        legend="Distance"
        hint="Up to this far from you, and within their distance too."
        options={DISTANCES}
        value={distance}
        onChange={setDistance}
        error={e.maxDistanceKm}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="text-label-s text-fg-muted mb-2 font-semibold">In your results</legend>
        <label className="text-body-m text-fg flex items-start gap-3">
          <input
            type="checkbox"
            name="hideLiked"
            defaultChecked={defaults.hideLiked}
            className="accent-brand mt-0.5 size-5 shrink-0"
          />
          Hide people I&rsquo;ve liked or matched with
        </label>
        <label className="text-body-m text-fg flex items-start gap-3">
          <input
            type="checkbox"
            name="showPassed"
            defaultChecked={defaults.showPassed}
            className="accent-brand mt-0.5 size-5 shrink-0"
          />
          <span>
            Show people I&rsquo;ve passed on
            <span className="text-body-s text-fg-muted block">
              They&rsquo;re marked &ldquo;Passed&rdquo;. Undoing a pass comes with Premium.
            </span>
          </span>
        </label>
      </fieldset>

      <MoreFilters
        state={filters}
        onChange={(field, next) => setFilters((s) => ({ ...s, [field]: next }))}
        canFilter={more.canFilter}
        myInterests={more.myInterests}
        errors={e}
      />

      {/* Pinned to the bottom of the screen, so it's never a long scroll away. */}
      <div className="bg-canvas/95 border-border sticky bottom-0 -mx-6 mt-auto flex flex-col gap-2 border-t px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        {(e.form || fieldErrors > 0) && (
          <p role="alert" className="text-fg-danger text-body-s">
            {e.form ?? "Check the highlighted filters above."}
          </p>
        )}
        <SubmitButton pending={pending}>Show results</SubmitButton>
      </div>
    </form>
  );
}

function AgeSelect({
  label,
  name,
  value,
  onChange,
}: {
  label: string;
  name: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex flex-1 flex-col gap-1">
      <span className="text-caption text-fg-subtle">{label}</span>
      <select
        name={name}
        value={value}
        onChange={(ev) => onChange(Number(ev.target.value))}
        className="bg-surface text-fg text-body-m border-border h-13 rounded-md border px-3"
      >
        {AGES.map((a) => (
          <option key={a} value={a}>
            {a === AGE_FILTER.max ? `${a}+` : a}
          </option>
        ))}
      </select>
    </label>
  );
}
