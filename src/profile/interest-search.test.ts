// @vitest-environment node
import { describe, expect, it } from "vitest";
import { interestMatches } from "./interest-search";

describe("interestMatches", () => {
  it("shows everything for an empty or blank search", () => {
    expect(interestMatches("", "Hiking", "Outdoors")).toBe(true);
    expect(interestMatches("   ", "Hiking", "Outdoors")).toBe(true);
  });

  it("matches part of a label, ignoring case", () => {
    expect(interestMatches("HIK", "Hiking", "Outdoors")).toBe(true);
    expect(interestMatches("climb", "Hiking", "Outdoors")).toBe(false);
  });

  it("matches the category, so a whole group can be found", () => {
    expect(interestMatches("music", "Jazz", "Music")).toBe(true);
  });

  it("ignores accents in either direction", () => {
    expect(interestMatches("cafe", "Café culture", "Food & drink")).toBe(true);
    expect(interestMatches("café", "Cafe culture", "Food & drink")).toBe(true);
  });
});
