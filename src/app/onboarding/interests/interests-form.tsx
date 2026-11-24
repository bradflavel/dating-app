"use client";
import { useState } from "react";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/components/ui/use-form-action";
import { submitInterests, type FormState } from "@/profile/actions";
import { MAX_INTERESTS, MIN_INTERESTS } from "@/profile/options";

type Group = { category: string; options: { value: string; label: string }[] };

export function InterestsForm({ groups, selected }: { groups: Group[]; selected: string[] }) {
  const { state, pending, onSubmit } = useFormAction<FormState>(submitInterests, {});
  const [chosen, setChosen] = useState<string[]>(selected);
  const tooFew = chosen.length < MIN_INTERESTS;

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-6">
      {groups.map((g) => (
        <ChoiceChips
          key={g.category}
          multiple
          name="interest"
          legend={g.category}
          options={g.options}
          value={chosen}
          max={MAX_INTERESTS}
          onChange={setChosen}
        />
      ))}
      <div className="bg-canvas sticky bottom-0 mt-auto flex flex-col gap-2 pt-4 pb-2">
        <p className="text-body-s text-fg-muted text-center" aria-live="polite">
          {chosen.length} of {MAX_INTERESTS} selected
          {tooFew ? ` · pick at least ${MIN_INTERESTS}` : ""}
        </p>
        {state.errors?.interestIds && (
          <p role="alert" className="text-fg-danger text-body-s text-center">
            {state.errors.interestIds}
          </p>
        )}
        <SubmitButton pending={pending} disabled={tooFew}>
          Continue
        </SubmitButton>
      </div>
    </form>
  );
}
