"use client";
import { useState } from "react";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field } from "@/components/ui/field";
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

export function AboutForm({ defaults, editing }: { defaults: Defaults; editing: boolean }) {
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
      <Field
        name="birthdate"
        label="Birthday"
        type="date"
        autoComplete="bday"
        hint="Only your age is shown. You must be 18 or older."
        value={birthdate}
        onChange={(ev) => setBirthdate(ev.target.value)}
        error={e.birthdate}
      />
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
        legend="Show me"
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
