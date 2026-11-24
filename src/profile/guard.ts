import "server-only";
import { redirect } from "next/navigation";
import { nextOnboardingStep, ONBOARDING_STEPS, type OnboardingStep } from "./data";

/**
 * Lets people revisit earlier steps but not skip ahead: a step is only reachable once
 * every step before it is done. Redirects to the first unfinished step otherwise.
 */
export async function guardStep(userId: string, step: OnboardingStep): Promise<void> {
  const next = await nextOnboardingStep(userId);
  if (next && ONBOARDING_STEPS.indexOf(step) > ONBOARDING_STEPS.indexOf(next)) {
    redirect(`/onboarding/${next}`);
  }
}
