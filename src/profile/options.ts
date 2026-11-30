/**
 * Profile answer options (ADR 0015). One source of truth for database enums, validation
 * and form labels, so a label can never drift from the value that's stored.
 *
 * "prefer_not_to_say" is an explicit answer, distinct from leaving a field blank. Both
 * count as "not answered" for the reciprocity rule (you can only filter on fields you've
 * answered), but only blank fields prompt the user to complete their profile.
 */
const options = <const T extends readonly { value: string; label: string }[]>(o: T) => o;
const values = <T extends readonly { value: string }[]>(o: T) =>
  o.map((x) => x.value) as unknown as [T[number]["value"], ...T[number]["value"][]];

export const GENDERS = options([
  { value: "woman", label: "Woman" },
  { value: "man", label: "Man" },
  { value: "nonbinary", label: "Non-binary" },
]);

/** "Show me" choices, stored as the set of genders someone wants to see. */
export const SHOW_ME = options([
  { value: "women", label: "Women" },
  { value: "men", label: "Men" },
  { value: "everyone", label: "Everyone" },
]);

export const DRINKING = options([
  { value: "never", label: "Never" },
  { value: "socially", label: "Socially" },
  { value: "often", label: "Often" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
]);

export const SMOKING = options([
  { value: "never", label: "Never" },
  { value: "sometimes", label: "Sometimes" },
  { value: "regularly", label: "Regularly" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
]);

export const KIDS = options([
  { value: "wants", label: "Want kids" },
  { value: "open", label: "Open to kids" },
  { value: "doesnt_want", label: "Don't want kids" },
  { value: "has_kids", label: "Have kids" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
]);

export const BODY_TYPES = options([
  { value: "slim", label: "Slim" },
  { value: "athletic", label: "Athletic" },
  { value: "average", label: "Average" },
  { value: "curvy", label: "Curvy" },
  { value: "a_few_extra_kg", label: "A few extra kg" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
]);

/** Special category data (GDPR art. 9): stored only with explicit consent (ADR 0015). */
export const RELIGIONS = options([
  { value: "christian", label: "Christian" },
  { value: "muslim", label: "Muslim" },
  { value: "hindu", label: "Hindu" },
  { value: "buddhist", label: "Buddhist" },
  { value: "jewish", label: "Jewish" },
  { value: "sikh", label: "Sikh" },
  { value: "spiritual", label: "Spiritual" },
  { value: "not_religious", label: "Not religious" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
]);

/** Special category data (GDPR art. 9): stored only with explicit consent (ADR 0015). */
export const POLITICS = options([
  { value: "liberal", label: "Liberal" },
  { value: "moderate", label: "Moderate" },
  { value: "conservative", label: "Conservative" },
  { value: "not_political", label: "Not political" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
]);

export const GENDER_VALUES = values(GENDERS);
export const SHOW_ME_VALUES = values(SHOW_ME);
export const DRINKING_VALUES = values(DRINKING);
export const SMOKING_VALUES = values(SMOKING);
export const KIDS_VALUES = values(KIDS);
export const BODY_TYPE_VALUES = values(BODY_TYPES);
export const RELIGION_VALUES = values(RELIGIONS);
export const POLITICS_VALUES = values(POLITICS);

export type Gender = (typeof GENDER_VALUES)[number];
export type ShowMe = (typeof SHOW_ME_VALUES)[number];

/** Maps a "Show me" choice to the genders it includes. */
export function gendersFor(showMe: ShowMe): Gender[] {
  if (showMe === "women") return ["woman"];
  if (showMe === "men") return ["man"];
  return [...GENDER_VALUES];
}

/** The reverse of gendersFor, for pre-filling the form. */
export function showMeFor(genders: readonly Gender[]): ShowMe | undefined {
  const set = new Set(genders);
  if (set.size === GENDER_VALUES.length) return "everyone";
  if (set.size === 1 && set.has("woman")) return "women";
  if (set.size === 1 && set.has("man")) return "men";
  return undefined;
}

/** A short bio, shown at the top of your profile. */
export const MAX_BIO = 500;
export const MIN_AGE = 18;
export const MAX_AGE = 100;
export const MIN_INTERESTS = 3;
export const MAX_INTERESTS = 10;
export const HEIGHT_CM = { min: 120, max: 230 } as const;

/**
 * Personality is stored as 0 (introvert) to 100 (extrovert) and shown, filtered and
 * matched in three bands. One definition, so onboarding, profiles and filters agree.
 */
export const PERSONALITY_TYPES = options([
  { value: "introvert", label: "Introvert" },
  { value: "ambivert", label: "Ambivert" },
  { value: "extrovert", label: "Extrovert" },
]);
export const PERSONALITY_TYPE_VALUES = values(PERSONALITY_TYPES);
export type PersonalityType = (typeof PERSONALITY_TYPE_VALUES)[number];

export function personalityType(personality: number): PersonalityType {
  if (personality < 35) return "introvert";
  if (personality > 65) return "extrovert";
  return "ambivert";
}
