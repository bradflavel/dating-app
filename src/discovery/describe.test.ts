// @vitest-environment node
import { describe, expect, it } from "vitest";
import { lifestyleChips, personalityLabel } from "./describe";

const none = {
  personality: null,
  drinking: null,
  smoking: null,
  kids: null,
  bodyType: null,
  heightCm: null,
  religion: null,
  politics: null,
};

describe("lifestyleChips", () => {
  it("describes answers in the third person, in a fixed order", () => {
    expect(
      lifestyleChips({
        personality: 50,
        drinking: "socially",
        smoking: "never",
        kids: "wants",
        bodyType: "athletic",
        heightCm: 170,
        religion: "spiritual",
        politics: null,
      }),
    ).toEqual([
      "Ambivert",
      "Drinks socially",
      "Never smokes",
      "Wants kids",
      "Athletic",
      "170 cm",
      "Spiritual",
    ]);
  });

  it("leaves out unanswered and 'prefer not to say' answers", () => {
    expect(lifestyleChips(none)).toEqual([]);
    expect(
      lifestyleChips({
        ...none,
        drinking: "prefer_not_to_say",
        bodyType: "prefer_not_to_say",
        religion: "prefer_not_to_say",
      }),
    ).toEqual([]);
  });
});

describe("personalityLabel", () => {
  it.each([
    [0, "Introvert"],
    [34, "Introvert"],
    [35, "Ambivert"],
    [65, "Ambivert"],
    [66, "Extrovert"],
    [100, "Extrovert"],
  ])("%i is %s, the same bands onboarding shows", (value, label) => {
    expect(personalityLabel(value)).toBe(label);
  });
});
