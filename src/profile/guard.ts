import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { nextOnboardingStep, ONBOARDING_STEPS, type OnboardingStep } from "./data";

/** The first unfinished step, or null once onboarding is done. One query per request. */
export const onboardingStatus = cache(nextOnboardingStep);

/**
 * Lets people revisit earlier steps but not skip ahead: a step is only reachable once
 * every step before it is done. Redirects to the first unfinished step otherwise.
 * `editing` is true once onboarding is finished and the step is being used to edit.
 */
export async function guardStep(
  userId: string,
  step: OnboardingStep,
): Promise<{ editing: boolean }> {
  const next = await onboardingStatus(userId);
  if (next && ONBOARDING_STEPS.indexOf(step) > ONBOARDING_STEPS.indexOf(next)) {
    redirect(`/onboarding/${next}`);
  }
  return { editing: next === null };
}
