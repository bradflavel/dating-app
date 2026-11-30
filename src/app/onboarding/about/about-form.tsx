"use client";
import { useState } from "react";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field } from "@/components/ui/field";
import { InfoTip } from "@/components/ui/info-tip";
import { LocalDate } from "@/components/ui/local-date";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/components/ui/use-form-action";
import { submitAbout, type FormState } from "@/profile/actions";
import { GENDER_DETAILS, GENDERS, MAX_BIO, MAX_GENDER_DETAILS, OPEN_TO } from "@/profile/options";

type Defaults = {
  firstName: string;
  birthdate: string;
  gender: string | null;
  openTo: string[];
  genderDetails: string[];
  bio: string;
};

export function AboutForm({
  defaults,
  editing,
  birthday,
}: {
  defaults: Defaults;
  editing: boolean;
  /** Locked after the first week; `until` (ISO) is when the one correction runs out. */
  birthday: { locked: boolean; until: string | null };
}) {
  const { state, pending, onSubmit } = useFormAction<FormState>(submitAbout, {});
  // Controlled fields keep their values if the server returns validation errors.
  const [firstName, setFirstName] = useState(defaults.firstName);
  const [birthdate, setBirthdate] = useState(defaults.birthdate);
  const [gender, setGender] = useState(defaults.gender);
  const [openTo, setOpenTo] = useState(defaults.openTo);
  const [details, setDetails] = useState(defaults.genderDetails);
  // Open at first if they've added some. After that the person opens and closes it.
  const [detailsOpen] = useState(defaults.genderDetails.length > 0);
  const [bio, setBio] = useState(defaults.bio);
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
            <LocalDate iso={birthdate} style="full" calendarDate />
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
            birthday.until ? (
              <>
                You can correct this once, until <LocalDate iso={birthday.until} style="long" />.
              </>
            ) : (
              "Only your age is shown. You must be 18 or older."
            )
          }
          value={birthdate}
          onChange={(ev) => setBirthdate(ev.target.value)}
          error={e.birthdate}
        />
      )}
      <ChoiceChips
        name="gender"
        legend="I am a"
        legendExtra={
          <InfoTip id="gender-tip" label="About choosing your gender">
            Choose the gender you identify as. You can add more, like Trans woman, below.
          </InfoTip>
        }
        options={GENDERS}
        value={gender}
        onChange={setGender}
        error={e.gender}
      />
      <details open={detailsOpen} className="group -mt-3">
        <summary className="text-fg-brand text-body-s cursor-pointer list-none font-semibold group-open:mb-3">
          Add more about your gender
        </summary>
        <ChoiceChips
          multiple
          name="genderDetails"
          legend={`Optional, up to ${MAX_GENDER_DETAILS}`}
          options={GENDER_DETAILS}
          value={details}
          onChange={setDetails}
          max={MAX_GENDER_DETAILS}
          error={e.genderDetails}
        />
        <p className="text-body-s text-fg-subtle mt-2 flex items-center gap-2">
          Shown on your profile. Never used for matching.
          <InfoTip id="gender-detail-tip" label="About gender details">
            Matching uses only Woman, Man or Non-binary. These words are just for your profile, and
            nobody can filter on them.
          </InfoTip>
        </p>
      </details>
      <ChoiceChips
        multiple
        name="openTo"
        legend="I'm open to"
        options={OPEN_TO}
        value={openTo}
        onChange={setOpenTo}
        error={e.openTo}
      />
      <div className="flex flex-col gap-2">
        <label htmlFor="bio" className="text-label-s text-fg-muted font-semibold">
          About me <span className="font-normal">(optional)</span>
        </label>
        <textarea
          id="bio"
          name="bio"
          value={bio}
          onChange={(ev) => setBio(ev.target.value)}
          maxLength={MAX_BIO}
          rows={5}
          placeholder="What's a good Sunday for you?"
          aria-invalid={e.bio ? true : undefined}
          aria-describedby={e.bio ? "bio-error" : "bio-count"}
          className="bg-surface text-fg text-body-m border-border focus:border-border-brand rounded-md border px-4 py-3 outline-none"
        />
        {e.bio ? (
          <p id="bio-error" role="alert" className="text-fg-danger text-body-s">
            {e.bio}
          </p>
        ) : (
          <p id="bio-count" className="text-caption text-fg-subtle text-right">
            {bio.length} / {MAX_BIO}
          </p>
        )}
      </div>
      <div className="mt-auto pt-4">
        <SubmitButton pending={pending}>{editing ? "Save" : "Continue"}</SubmitButton>
      </div>
    </form>
  );
}
