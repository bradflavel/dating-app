import { BODY_TYPES, PERSONALITY_TYPES, POLITICS, RELIGIONS } from "@/profile/options";

/**
 * The deeper Discover filters (ADR 0015, ADR 0021), shared by the browser and the server.
 *
 * Each filter is a set of accepted answers plus a dealbreaker switch: on, people who
 * don't match are hidden (both ways, like every filter); off, people who match are
 * sorted higher. You can only filter on something you've answered yourself.
 */
export const FILTER_FIELDS = [
  "interests",
  "personality",
  "drinking",
  "smoking",
  "kids",
  "body_type",
  "religion",
  "politics",
] as const;
export type FilterField = (typeof FILTER_FIELDS)[number];

/** Religion and politics: only usable with consent, and never spelled out in reasons. */
export const SENSITIVE_FILTER_FIELDS: readonly FilterField[] = ["religion", "politics"];

type Option = { value: string; label: string };
const answerable = (options: readonly Option[]) =>
  options.filter((o) => o.value !== "prefer_not_to_say");

/**
 * Filter choices, worded about the other person ("Never smokes"). Interests are the
 * viewer's own interests, so they're loaded per person instead.
 */
export const FILTER_OPTIONS: Record<Exclude<FilterField, "interests">, readonly Option[]> = {
  personality: PERSONALITY_TYPES,
  drinking: [
    { value: "never", label: "Never drinks" },
    { value: "socially", label: "Drinks socially" },
    { value: "often", label: "Drinks often" },
  ],
  smoking: [
    { value: "never", label: "Never smokes" },
    { value: "sometimes", label: "Smokes sometimes" },
    { value: "regularly", label: "Smokes regularly" },
  ],
  kids: [
    { value: "wants", label: "Wants kids" },
    { value: "open", label: "Open to kids" },
    { value: "doesnt_want", label: "Doesn't want kids" },
    { value: "has_kids", label: "Has kids" },
  ],
  body_type: answerable(BODY_TYPES),
  religion: answerable(RELIGIONS),
  politics: answerable(POLITICS),
};

export const FILTER_LABELS: Record<FilterField, string> = {
  interests: "Interests",
  personality: "Personality",
  drinking: "Drinking",
  smoking: "Smoking",
  kids: "Kids",
  body_type: "Body type",
  religion: "Religion",
  politics: "Politics",
};

/** The label for one answer, e.g. ("smoking", "never") → "Never smokes". */
export function answerLabel(
  field: Exclude<FilterField, "interests">,
  value: string,
): string | undefined {
  return FILTER_OPTIONS[field].find((o) => o.value === value)?.label;
}

export type FilterSetting = { field: FilterField; values: string[]; dealbreaker: boolean };
