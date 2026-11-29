"use client";
import { useState } from "react";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field } from "@/components/ui/field";
import { InfoTip } from "@/components/ui/info-tip";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/components/ui/use-form-action";
import { submitAbout, type FormState } from "@/profile/actions";
import { GENDERS, SHOW_ME } from "@/profile/options";

type Defaults = {
  firstName: string;
  birthdate: string;
  gender: string | null;
  showMe: string | null;
};

export function AboutForm({
  defaults,
  editing,
  birthday,
}: {
  defaults: Defaults;
  editing: boolean;
  /** Locked after the first week; `until` is when the one correction runs out. */
  birthday: { locked: boolean; until: string | null };
}) {
  const { state, pending, onSubmit } = useFormAction<FormState>(submitAbout, {});
  // Controlled fields keep their values if the server returns validation errors.
  const [firstName, setFirstName] = useState(defaults.firstName);
  const [birthdate, setBirthdate] = useState(defaults.birthdate);
  const [gender, setGender] = useState(defaults.gender);
  const [showMe, setShowMe] = useState(defaults.showMe);
  const e = state.errors ?? {};

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-6" noValidate>
      <Field
        name="firstName"
        label="First name"
        autoComplete="given-name"
        value={firstName}
        onChange={(ev) => setFirstName(ev.target.value)}
        error={e.firstName}
        maxLength={40}
      />
      {birthday.locked ? (
        <div className="flex flex-col gap-1">
          <p className="text-label-s text-fg-muted flex items-center gap-2 font-semibold">
            Birthday
            <InfoTip id="birthday-tip" label="About your birthday">
              Birthdays can be corrected once in your first week, then they&rsquo;re locked so ages
              stay honest.
            </InfoTip>
          </p>
          <p className="text-body-m text-fg">
            {new Date(`${birthdate}T00:00:00`).toLocaleDateString("en-NZ", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
          <input type="hidden" name="birthdate" value={birthdate} />
        </div>
      ) : (
        <Field
          name="birthdate"
          label="Birthday"
          type="date"
          autoComplete="bday"
          hint={
            birthday.until
              ? `You can correct this once, until ${birthday.until}.`
              : "Only your age is shown. You must be 18 or older."
          }
          value={birthdate}
          onChange={(ev) => setBirthdate(ev.target.value)}
          error={e.birthdate}
        />
      )}
      <ChoiceChips
        name="gender"
        legend="I am a"
        options={GENDERS}
        value={gender}
        onChange={setGender}
        error={e.gender}
      />
      <ChoiceChips
        name="showMe"
        legend="I'm open to"
        options={SHOW_ME}
        value={showMe}
        onChange={setShowMe}
        error={e.showMe}
      />
      <div className="mt-auto pt-4">
        <SubmitButton pending={pending}>{editing ? "Save" : "Continue"}</SubmitButton>
      </div>
    </form>
  );
}
