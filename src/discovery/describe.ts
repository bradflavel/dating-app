import {
  BODY_TYPES,
  PERSONALITY_TYPES,
  POLITICS,
  RELIGIONS,
  personalityType,
} from "@/profile/options";

/**
 * Turns someone's lifestyle answers into the chips on their profile, phrased about them
 * ("Never drinks") rather than the first-person wording used in onboarding ("Never").
 * "Prefer not to say" and unanswered questions are simply left out.
 */
export type LifestyleAnswers = {
  personality: number | null;
  drinking: string | null;
  smoking: string | null;
  kids: string | null;
  bodyType: string | null;
  heightCm: number | null;
  religion: string | null;
  politics: string | null;
};

const DRINKING_CHIP: Record<string, string> = {
  never: "Never drinks",
  socially: "Drinks socially",
  often: "Drinks often",
};
const SMOKING_CHIP: Record<string, string> = {
  never: "Never smokes",
  sometimes: "Smokes sometimes",
  regularly: "Smokes regularly",
};
const KIDS_CHIP: Record<string, string> = {
  wants: "Wants kids",
  open: "Open to kids",
  doesnt_want: "Doesn't want kids",
  has_kids: "Has kids",
};

const labelIn = (options: readonly { value: string; label: string }[], value: string | null) =>
  value && value !== "prefer_not_to_say"
    ? options.find((o) => o.value === value)?.label
    : undefined;

export function personalityLabel(personality: number | null): string | undefined {
  if (personality === null) return undefined;
  return labelIn(PERSONALITY_TYPES, personalityType(personality));
}

export function lifestyleChips(answers: LifestyleAnswers): string[] {
  return [
    personalityLabel(answers.personality),
    answers.drinking ? DRINKING_CHIP[answers.drinking] : undefined,
    answers.smoking ? SMOKING_CHIP[answers.smoking] : undefined,
    answers.kids ? KIDS_CHIP[answers.kids] : undefined,
    labelIn(BODY_TYPES, answers.bodyType),
    answers.heightCm ? `${answers.heightCm} cm` : undefined,
    answers.religion === "other" ? "Other faith" : labelIn(RELIGIONS, answers.religion),
    answers.politics === "other" ? "Other politics" : labelIn(POLITICS, answers.politics),
  ].filter((chip): chip is string => Boolean(chip));
}
