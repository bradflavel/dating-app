import { describe, expect, it } from "vitest";
import { withoutInvisible } from "./clean";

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
