/** Onboarding routes in order. Photos (Phase 3d) will be inserted as step 2. */
export const ONBOARDING_STEP_PATHS = [
  "/onboarding/about",
  "/onboarding/interests",
  "/onboarding/lifestyle",
  "/onboarding/location",
] as const;

/**
 * Where a step's back arrow goes. During sign-up it's the previous step (none on step 1).
 * When editing a finished profile, every step returns to the profile.
 */
export function backHref(step: number, editing: boolean): string | null {
  if (editing) return "/home";
  return step > 1 ? ONBOARDING_STEP_PATHS[step - 2] : null;
}
