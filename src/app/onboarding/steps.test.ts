// @vitest-environment node
import { describe, expect, it } from "vitest";
import { backHref } from "./steps";

describe("backHref", () => {
  it("goes to the previous step during sign-up, with no way back from step 1", () => {
    expect(backHref(1, false)).toBeNull();
    expect(backHref(2, false)).toBe("/onboarding/about");
    expect(backHref(3, false)).toBe("/onboarding/photos");
    expect(backHref(5, false)).toBe("/onboarding/lifestyle");
  });

  it("always returns to the profile when editing", () => {
    expect(backHref(1, true)).toBe("/home");
    expect(backHref(3, true)).toBe("/home");
  });
});
