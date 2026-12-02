"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/auth/session";
import { consumeRateLimit } from "@/rate-limit";
import { locationChangeAllowed } from "./location-limit";
import {
  BirthdateLockedError,
  nextOnboardingStep,
  saveAbout,
  saveInterests,
  saveLifestyle,
  saveLocation,
  UnknownInterestError,
} from "./data";
import {
  aboutSchema,
  fieldErrors,
  interestsSchema,
  lifestyleSchema,
  locationSchema,
} from "./validation";

/**
 * Onboarding form actions. Each one:
 * 1. identifies the user from the server-side session (never from form data),
 * 2. validates the submitted fields at the boundary,
 * 3. saves via the data layer, which enforces the privacy rules again,
 * 4. sends the user to their next unfinished step.
 */
export type FormState = { errors?: Record<string, string> };

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};
const optionalText = (fd: FormData, key: string) => text(fd, key) || null;
const optionalInt = (fd: FormData, key: string) => {
  const v = text(fd, key).trim();
  return v === "" ? null : Number(v);
};
const number = (fd: FormData, key: string) => {
  const v = text(fd, key).trim();
  return v === "" ? Number.NaN : Number(v);
};

/**
 * Profile edits are limited (ADR 0031). Location most of all, with its own daily budget
 * shared with travel mode (src/profile/location-limit.ts).
 */
const PROFILE_EDITS_PER_HOUR = 30;

async function tooMany(userId: string, what: "profile" | "location"): Promise<FormState | null> {
  const allowed =
    what === "location"
      ? await locationChangeAllowed(userId, "home")
      : (await consumeRateLimit(`profile:${userId}`, PROFILE_EDITS_PER_HOUR, 3600)).allowed;
  if (allowed) return null;
  return what === "location"
    ? { errors: { location: "You've updated your location a lot today. Try again tomorrow." } }
    : { errors: { form: "You've made a lot of changes recently. Try again later." } };
}

async function goToNextStep(userId: string): Promise<never> {
  const next = await nextOnboardingStep(userId);
  redirect(next ? `/onboarding/${next}` : "/home");
}

export async function submitAbout(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = aboutSchema().safeParse({
    firstName: text(fd, "firstName"),
    birthdate: text(fd, "birthdate"),
    gender: text(fd, "gender"),
    openTo: fd.getAll("openTo").map(String),
    genderDetails: fd.getAll("genderDetails").map(String),
    bio: text(fd, "bio"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const slow = await tooMany(user.id, "profile");
  if (slow) return slow;
  try {
    await saveAbout(user.id, parsed.data);
  } catch (error) {
    if (error instanceof BirthdateLockedError) return { errors: { birthdate: error.message } };
    throw error;
  }
  return goToNextStep(user.id);
}

export async function submitInterests(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = interestsSchema.safeParse({
    interestIds: fd.getAll("interest").map((v) => Number(v)),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const slow = await tooMany(user.id, "profile");
  if (slow) return slow;
  try {
    await saveInterests(user.id, parsed.data.interestIds);
  } catch (error) {
    if (error instanceof UnknownInterestError) {
      return { errors: { interestIds: "Something went wrong. Please choose again" } };
    }
    throw error;
  }
  return goToNextStep(user.id);
}

export async function submitLifestyle(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = lifestyleSchema.safeParse({
    personality: optionalInt(fd, "personality"),
    drinking: optionalText(fd, "drinking"),
    smoking: optionalText(fd, "smoking"),
    kids: optionalText(fd, "kids"),
    bodyType: optionalText(fd, "bodyType"),
    heightCm: optionalInt(fd, "heightCm"),
    religion: optionalText(fd, "religion"),
    politics: optionalText(fd, "politics"),
    valuesConsent: fd.get("valuesConsent") === "on",
    showValuesOnProfile: fd.get("showValuesOnProfile") === "on",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const slow = await tooMany(user.id, "profile");
  if (slow) return slow;
  await saveLifestyle(user.id, parsed.data);
  return goToNextStep(user.id);
}

export async function submitLocation(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = locationSchema.safeParse({
    latitude: number(fd, "latitude"),
    longitude: number(fd, "longitude"),
  });
  if (!parsed.success) {
    return { errors: { location: "We couldn't read your location. Please try again" } };
  }
  const slow = await tooMany(user.id, "location");
  if (slow) return slow;
  await saveLocation(user.id, parsed.data);
  // From the Location page, stay there; during sign-up, go on to the next step.
  if (fd.get("stay") === "1") {
    refresh();
    return {};
  }
  return goToNextStep(user.id);
}
