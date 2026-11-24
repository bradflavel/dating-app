import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { getProfile, hasValuesConsent } from "@/profile/data";
import { guardStep } from "@/profile/guard";
import { StepHeader } from "../step-header";
import { LifestyleForm } from "./lifestyle-form";

export const metadata: Metadata = { title: "Lifestyle & values" };

export default function LifestylePage() {
  return (
    <>
      <StepHeader
        step={3}
        title="Lifestyle & values"
        subtitle="All optional. What you answer, you can filter on, and you'll only be shown to people whose filters you fit."
      />
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <LifestyleStep />
      </Suspense>
    </>
  );
}

async function LifestyleStep() {
  const user = await requireUser();
  const { editing } = await guardStep(user.id, "lifestyle");
  const [p, consent] = await Promise.all([getProfile(user.id), hasValuesConsent(user.id)]);
  return (
    <LifestyleForm
      editing={editing}
      defaults={{
        personality: p?.personality ?? null,
        drinking: p?.drinking ?? null,
        smoking: p?.smoking ?? null,
        kids: p?.kids ?? null,
        bodyType: p?.bodyType ?? null,
        heightCm: p?.heightCm ?? null,
        religion: p?.religion ?? null,
        politics: p?.politics ?? null,
        valuesConsent: consent,
        showValuesOnProfile: p?.showValuesOnProfile ?? false,
      }}
    />
  );
}
