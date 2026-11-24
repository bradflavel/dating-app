"use client";
import { useState } from "react";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/components/ui/use-form-action";
import { submitInterests, type FormState } from "@/profile/actions";
import { interestMatches } from "@/profile/interest-search";
import { MAX_INTERESTS, MIN_INTERESTS } from "@/profile/options";

type Group = { category: string; options: { value: string; label: string }[] };

export function InterestsForm({
  groups,
  selected,
  editing,
}: {
  groups: Group[];
  selected: string[];
  editing: boolean;
}) {
  const { state, pending, onSubmit } = useFormAction<FormState>(submitInterests, {});
  const [chosen, setChosen] = useState<string[]>(selected);
  const [query, setQuery] = useState("");
  const tooFew = chosen.length < MIN_INTERESTS;

  // Filtered-out chips are hidden rather than removed, so choices made before searching
  // are still submitted with the form.
  const visible = groups.map((g) => ({
    ...g,
    matches: new Set(
      g.options.filter((o) => interestMatches(query, o.label, g.category)).map((o) => o.value),
    ),
  }));
  const nothingMatches = visible.every((g) => g.matches.size === 0);

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-6">
      <Field
        name="interestSearch"
        label="Search interests"
        type="search"
        autoComplete="off"
        enterKeyHint="search"
        value={query}
        onChange={(ev) => setQuery(ev.target.value)}
        // Enter in a search box would otherwise submit the whole step.
        onKeyDown={(ev) => ev.key === "Enter" && ev.preventDefault()}
      />
      {nothingMatches && (
        <p className="text-body-m text-fg-muted" role="status">
          No interests match &ldquo;{query.trim()}&rdquo;.
        </p>
      )}
      {visible.map((g) => (
        <div key={g.category} hidden={g.matches.size === 0}>
          <ChoiceChips
            multiple
            name="interest"
            legend={g.category}
            options={g.options}
            value={chosen}
            max={MAX_INTERESTS}
            onChange={setChosen}
            isHidden={(o) => !g.matches.has(o.value)}
          />
        </div>
      ))}
      <div className="bg-canvas sticky bottom-0 mt-auto flex flex-col gap-2 pt-4 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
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
          {editing ? "Save" : "Continue"}
        </SubmitButton>
      </div>
    </form>
  );
}
