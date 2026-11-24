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
        step={4}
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
  const defaults = {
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
  };
  return (
    // Keyed by the saved values, so the form rebuilds when they change (Next keeps the
    // page alive between visits, and the form copies its defaults into state once).
    <LifestyleForm key={JSON.stringify(defaults)} editing={editing} defaults={defaults} />
  );
}
