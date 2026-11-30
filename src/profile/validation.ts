import { z } from "zod";
import { cleanBio } from "@/text/clean";
import {
  BODY_TYPE_VALUES,
  DRINKING_VALUES,
  GENDER_DETAIL_VALUES,
  GENDER_VALUES,
  HEIGHT_CM,
  KIDS_VALUES,
  MAX_AGE,
  MAX_BIO,
  MAX_GENDER_DETAILS,
  MAX_INTERESTS,
  MIN_AGE,
  MIN_INTERESTS,
  POLITICS_VALUES,
  RELIGION_VALUES,
  SMOKING_VALUES,
  sortGenders,
} from "./options";

/**
 * Validation for each onboarding step (ADR 0015). The server always re-validates.
 * Client-side use is only for instant feedback.
 */

/** Whole years between a YYYY-MM-DD birthdate and `today` (UTC calendar dates). */
export function ageOn(birthdate: string, today: Date = new Date()): number {
  const [y, m, d] = birthdate.split("-").map(Number);
  let age = today.getUTCFullYear() - y;
  const beforeBirthday =
    today.getUTCMonth() + 1 < m || (today.getUTCMonth() + 1 === m && today.getUTCDate() < d);
  if (beforeBirthday) age -= 1;
  return age;
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** A set of genders someone is open to or searching for: at least one (ADR 0038). */
export const gendersSchema = z
  .array(z.enum(GENDER_VALUES), "Choose at least one")
  .min(1, "Choose at least one")
  .transform(sortGenders);

export function aboutSchema(today: Date = new Date()) {
  return z.object({
    firstName: z
      .string()
      .trim()
      .min(1, "Enter your first name")
      .max(40, "Keep it under 40 characters")
      .regex(
        /^\p{L}[\p{L}\p{M}' -]*$/u,
        "Use letters only (spaces, hyphens and apostrophes are fine)",
      ),
    birthdate: z
      .string()
      .refine(isRealDate, "Enter a valid date")
      .refine((v) => ageOn(v, today) >= MIN_AGE, `You must be ${MIN_AGE} or older to use this app`)
      .refine((v) => ageOn(v, today) <= MAX_AGE, "Check your birthday"),
    gender: z.enum(GENDER_VALUES, "Choose an option"),
    openTo: gendersSchema,
    /** Optional words about your gender, shown on your profile. Left out, they're kept. */
    genderDetails: z
      .array(z.enum(GENDER_DETAIL_VALUES))
      .max(MAX_GENDER_DETAILS, `Choose up to ${MAX_GENDER_DETAILS}`)
      .transform((d) => [...new Set(d)])
      .optional(),
    /** Optional. Left out, the saved bio is kept. */
    bio: z
      .string()
      .transform(cleanBio)
      .pipe(z.string().max(MAX_BIO, `Keep it under ${MAX_BIO} characters`))
      .optional(),
  });
}
export type AboutInput = z.infer<ReturnType<typeof aboutSchema>>;

export const interestsSchema = z.object({
  interestIds: z
    .array(z.number().int().positive())
    .min(MIN_INTERESTS, `Pick at least ${MIN_INTERESTS}`)
    .max(MAX_INTERESTS, `Pick up to ${MAX_INTERESTS}`)
    .refine((ids) => new Set(ids).size === ids.length, "Each interest can only be picked once"),
});
export type InterestsInput = z.infer<typeof interestsSchema>;

const optional = <T extends readonly [string, ...string[]]>(values: T) => z.enum(values).nullable();

export const lifestyleSchema = z
  .object({
    personality: z.number().int().min(0).max(100).nullable(),
    drinking: optional(DRINKING_VALUES),
    smoking: optional(SMOKING_VALUES),
    kids: optional(KIDS_VALUES),
    bodyType: optional(BODY_TYPE_VALUES),
    heightCm: z
      .number()
      .int()
      .min(HEIGHT_CM.min, `Height must be between ${HEIGHT_CM.min} and ${HEIGHT_CM.max} cm`)
      .max(HEIGHT_CM.max, `Height must be between ${HEIGHT_CM.min} and ${HEIGHT_CM.max} cm`)
      .nullable(),
    religion: optional(RELIGION_VALUES),
    politics: optional(POLITICS_VALUES),
    /** Explicit consent to store religion and politics (special category data). */
    valuesConsent: z.boolean(),
    showValuesOnProfile: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const answeredValues = v.religion !== null || v.politics !== null;
    if (answeredValues && !v.valuesConsent) {
      ctx.addIssue({
        code: "custom",
        path: ["valuesConsent"],
        message: "Tick the consent box to save religion or politics, or clear those answers",
      });
    }
    if (v.showValuesOnProfile && !v.valuesConsent) {
      ctx.addIssue({
        code: "custom",
        path: ["showValuesOnProfile"],
        message: "Consent is needed before religion or politics can be shown",
      });
    }
  });
export type LifestyleInput = z.infer<typeof lifestyleSchema>;

export const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export type LocationInput = z.infer<typeof locationSchema>;

/** Field-level messages for forms: { fieldName: firstMessage }. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
