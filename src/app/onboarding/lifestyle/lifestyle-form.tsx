"use client";
import { useState } from "react";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/components/ui/use-form-action";
import { submitLifestyle, type FormState } from "@/profile/actions";
import {
  BODY_TYPES,
  DRINKING,
  HEIGHT_CM,
  KIDS,
  PERSONALITY_TYPES,
  personalityType,
  POLITICS,
  RELIGIONS,
  SMOKING,
} from "@/profile/options";

type Defaults = {
  personality: number | null;
  drinking: string | null;
  smoking: string | null;
  kids: string | null;
  bodyType: string | null;
  heightCm: number | null;
  religion: string | null;
  politics: string | null;
  valuesConsent: boolean;
  showValuesOnProfile: boolean;
};

const personalityLabel = (v: number) =>
  PERSONALITY_TYPES.find((p) => p.value === personalityType(v))?.label;

export function LifestyleForm({ defaults, editing }: { defaults: Defaults; editing: boolean }) {
  const { state, pending, onSubmit } = useFormAction<FormState>(submitLifestyle, {});
  const [personality, setPersonality] = useState<number | null>(defaults.personality);
  const [drinking, setDrinking] = useState(defaults.drinking);
  const [smoking, setSmoking] = useState(defaults.smoking);
  const [kids, setKids] = useState(defaults.kids);
  const [bodyType, setBodyType] = useState(defaults.bodyType);
  const [heightCm, setHeightCm] = useState(defaults.heightCm?.toString() ?? "");
  const [religion, setReligion] = useState(defaults.religion);
  const [politics, setPolitics] = useState(defaults.politics);
  const [valuesConsent, setValuesConsent] = useState(defaults.valuesConsent);
  const [showValues, setShowValues] = useState(defaults.showValuesOnProfile);
  const e = state.errors ?? {};

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-7" noValidate>
      <fieldset className="flex flex-col gap-3">
        <legend className="text-label-s text-fg-muted mb-2 font-semibold">
          I&apos;m more of an…
        </legend>
        <input type="hidden" name="personality" value={personality ?? ""} />
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={personality ?? 50}
          onChange={(ev) => setPersonality(Number(ev.target.value))}
          // A tap that doesn't move the thumb fires no change event, so tapping the
          // middle (where an unset slider sits) would otherwise leave it unanswered.
          onPointerUp={(ev) => setPersonality(Number(ev.currentTarget.value))}
          aria-label="Introvert to extrovert"
          aria-valuetext={personality === null ? "Not set" : personalityLabel(personality)}
          className={`accent-brand w-full ${personality === null ? "opacity-40" : ""}`}
        />
        <div className="text-caption text-fg-subtle flex justify-between">
          <span>Introvert</span>
          <span>Ambivert</span>
          <span>Extrovert</span>
        </div>
        <p className="text-body-s text-fg-muted">
          {personality === null ? (
            "Not set. Tap or move the slider to answer."
          ) : (
            <>
              {personalityLabel(personality)} ·{" "}
              <button
                type="button"
                className="text-fg-brand font-semibold"
                onClick={() => setPersonality(null)}
              >
                Clear
              </button>
            </>
          )}
        </p>
      </fieldset>

      <ChoiceChips
        name="drinking"
        legend="Drinking"
        options={DRINKING}
        value={drinking}
        onChange={setDrinking}
      />
      <ChoiceChips
        name="smoking"
        legend="Smoking"
        options={SMOKING}
        value={smoking}
        onChange={setSmoking}
      />
      <ChoiceChips name="kids" legend="Kids" options={KIDS} value={kids} onChange={setKids} />
      <ChoiceChips
        name="bodyType"
        legend="Body type"
        options={BODY_TYPES}
        value={bodyType}
        onChange={setBodyType}
      />
      <Field
        name="heightCm"
        label="Height (optional)"
        type="number"
        inputMode="numeric"
        min={HEIGHT_CM.min}
        max={HEIGHT_CM.max}
        placeholder="e.g. 175"
        suffix="cm"
        value={heightCm}
        onChange={(ev) => setHeightCm(ev.target.value)}
        error={e.heightCm}
      />

      <section
        className="border-border flex flex-col gap-5 border-t pt-6"
        aria-labelledby="values-heading"
      >
        <h2 id="values-heading" className="text-heading-s text-fg font-semibold">
          Values
        </h2>
        <ChoiceChips
          name="religion"
          legend="Religion"
          options={RELIGIONS}
          value={religion}
          onChange={setReligion}
        />
        <ChoiceChips
          name="politics"
          legend="Politics"
          options={POLITICS}
          value={politics}
          onChange={setPolitics}
        />

        <div className="bg-surface border-border flex flex-col gap-4 rounded-lg border p-4">
          <p className="text-body-s text-fg">
            Religion and politics are sensitive. They&apos;re only used for matching if you show
            them on your profile, so nobody can work out a hidden answer by filtering. Showing yours
            also lets you filter on other people&apos;s. You can remove them at any time by
            unticking the box below.
          </p>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              name="valuesConsent"
              checked={valuesConsent}
              onChange={(ev) => {
                setValuesConsent(ev.target.checked);
                if (!ev.target.checked) setShowValues(false);
              }}
              className="accent-brand mt-1 size-5 shrink-0"
            />
            <span className="text-body-m text-fg">
              I agree to my religion and political views being stored
            </span>
          </label>
          {e.valuesConsent && (
            <p role="alert" className="text-fg-danger text-body-s">
              {e.valuesConsent}
            </p>
          )}
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              name="showValuesOnProfile"
              checked={showValues}
              disabled={!valuesConsent}
              onChange={(ev) => setShowValues(ev.target.checked)}
              className="accent-brand mt-1 size-5 shrink-0"
            />
            <span className={`text-body-m ${valuesConsent ? "text-fg" : "text-fg-subtle"}`}>
              Show them on my profile and use them for matching
            </span>
          </label>
        </div>
      </section>

      <div className="mt-auto pt-2">
        <SubmitButton pending={pending}>{editing ? "Save" : "Continue"}</SubmitButton>
      </div>
    </form>
  );
}
