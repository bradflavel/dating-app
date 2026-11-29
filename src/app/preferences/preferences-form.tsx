"use client";
import { useState } from "react";
import { AgeSelect } from "@/app/filters/filters-form";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/components/ui/use-form-action";
import { submitPreferences } from "@/discovery/actions";
import { DISTANCE_STEPS_KM } from "@/discovery/options";
import type { FormState } from "@/profile/actions";
import { SHOW_ME } from "@/profile/options";

const DISTANCES = DISTANCE_STEPS_KM.map((d) => ({ value: String(d), label: `${d} km` }));

export function PreferencesForm({
  defaults,
}: {
  defaults: { showMe: string | null; ageMin: number; ageMax: number; maxDistanceKm: number };
}) {
  const { state, pending, onSubmit } = useFormAction<FormState>(submitPreferences, {});
  const [showMe, setShowMe] = useState<string | null>(defaults.showMe);
  const [ageMin, setAgeMin] = useState(defaults.ageMin);
  const [ageMax, setAgeMax] = useState(defaults.ageMax);
  const [distance, setDistance] = useState<string | null>(String(defaults.maxDistanceKm));
  const e = state.errors ?? {};

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-7" noValidate>
      <ChoiceChips
        name="showMe"
        legend="I'm open to"
        options={SHOW_ME}
        value={showMe}
        onChange={setShowMe}
        error={e.showMe}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="text-label-s text-fg-muted mb-2 font-semibold">Ages</legend>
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
        hint="How far away someone can be."
        options={DISTANCES}
        value={distance}
        onChange={setDistance}
        error={e.maxDistanceKm}
      />

      <div className="bg-canvas/95 border-border sticky bottom-0 -mx-6 mt-auto flex flex-col gap-2 border-t px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        {e.form && (
          <p role="alert" className="text-fg-danger text-body-s">
            {e.form}
          </p>
        )}
        <SubmitButton pending={pending}>Save preferences</SubmitButton>
      </div>
    </form>
  );
}
