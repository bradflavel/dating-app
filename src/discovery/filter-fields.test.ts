// @vitest-environment node
import { describe, expect, it } from "vitest";
import { DRINKING, KIDS, SMOKING } from "@/profile/options";
import { answerLabel, FILTER_OPTIONS } from "./filter-fields";

const answerable = (o: readonly { value: string }[]) =>
  o.map((x) => x.value).filter((v) => v !== "prefer_not_to_say");

describe("filter options", () => {
  it("offer exactly the answers people can give (never 'prefer not to say')", () => {
    expect(FILTER_OPTIONS.drinking.map((o) => o.value)).toEqual(answerable(DRINKING));
    expect(FILTER_OPTIONS.smoking.map((o) => o.value)).toEqual(answerable(SMOKING));
    expect(FILTER_OPTIONS.kids.map((o) => o.value)).toEqual(answerable(KIDS));
    for (const options of Object.values(FILTER_OPTIONS)) {
      expect(options.map((o) => o.value)).not.toContain("prefer_not_to_say");
    }
  });

  it("word answers about the other person", () => {
    expect(answerLabel("smoking", "never")).toBe("Never smokes");
    expect(answerLabel("kids", "wants")).toBe("Wants kids");
    expect(answerLabel("drinking", "unknown")).toBeUndefined();
  });
});
