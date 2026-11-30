import { describe, expect, it } from "vitest";
import { genderDetailLabels, gendersLabel, sortGenders } from "./options";

describe("gender helpers", () => {
  it("labels a set of genders briefly", () => {
    expect(gendersLabel(["woman"])).toBe("Women");
    expect(gendersLabel(["nonbinary", "woman"])).toBe("Women & Non-binary");
    expect(gendersLabel(["man", "nonbinary", "woman"])).toBe("Everyone");
  });

  it("sorts and de-duplicates genders", () => {
    expect(sortGenders(["nonbinary", "man", "man"])).toEqual(["man", "nonbinary"]);
  });

  it("labels gender details in a fixed order", () => {
    expect(genderDetailLabels(["questioning", "trans_woman"])).toEqual([
      "Trans woman",
      "Questioning",
    ]);
  });
});
