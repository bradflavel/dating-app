import { describe, expect, it } from "vitest";
import { cleanBio, withoutInvisible } from "./clean";

describe("withoutInvisible", () => {
  it("removes direction overrides, zero-width spaces and control characters", () => {
    expect(withoutInvisible("hello‮dlrow")).toBe("hellodlrow");
    expect(withoutInvisible("​​⁠")).toBe("");
    expect(withoutInvisible("a\u0007b\u007Fc")).toBe("abc");
  });

  it("keeps line breaks, tabs, accents and emoji joiners", () => {
    expect(withoutInvisible("line one\nline two\tend")).toBe("line one\nline two\tend");
    expect(withoutInvisible("café 👩‍💻 👍🏽")).toBe("café 👩‍💻 👍🏽");
  });
});

describe("cleanBio", () => {
  it("trims, removes invisible characters and allows at most one blank line in a row", () => {
    expect(cleanBio("  Hi there   \r\n\r\n\r\n\n\nI like\u200B walks.  \n")).toBe(
      "Hi there\n\nI like walks.",
    );
  });

  it("keeps single line breaks and emoji", () => {
    expect(cleanBio("Coffee ☕\nDogs 🐕")).toBe("Coffee ☕\nDogs 🐕");
  });

  it("turns whitespace-only text into an empty bio", () => {
    expect(cleanBio(" \n\u200B\t ")).toBe("");
  });
});
