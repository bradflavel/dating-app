import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { nextOnboardingStep } from "@/profile/data";

/** /onboarding sends people to their first unfinished step (or home when done). */
export default function OnboardingIndex() {
  return (
    <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
      <RedirectToNextStep />
    </Suspense>
  );
}

async function RedirectToNextStep(): Promise<never> {
  const user = await requireUser();
  const next = await nextOnboardingStep(user.id);
  redirect(next ? `/onboarding/${next}` : "/home");
}
