// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  aboutSchema,
  ageOn,
  fieldErrors,
  interestsSchema,
  lifestyleSchema,
  locationSchema,
} from "./validation";

const TODAY = new Date("2026-11-24T12:00:00Z");
const about = (over: Record<string, unknown> = {}) =>
  aboutSchema(TODAY).safeParse({
    firstName: "Alex",
    birthdate: "1996-06-12",
    gender: "man",
    openTo: ["woman"],
    ...over,
  });

describe("ageOn", () => {
  it("counts whole years, turning a year older on the birthday", () => {
    expect(ageOn("2008-11-24", TODAY)).toBe(18);
    expect(ageOn("2008-11-25", TODAY)).toBe(17);
    expect(ageOn("2008-11-23", TODAY)).toBe(18);
  });
});

describe("aboutSchema", () => {
  it("accepts a valid adult", () => {
    expect(about().success).toBe(true);
  });

  it("enforces 18+ exactly at the birthday boundary", () => {
    expect(about({ birthdate: "2008-11-24" }).success).toBe(true);
    const under = about({ birthdate: "2008-11-25" });
    expect(under.success).toBe(false);
    if (!under.success) expect(fieldErrors(under.error).birthdate).toMatch(/18 or older/);
  });

  it.each(["2001-02-30", "1996-13-01", "12/06/1996", "", "1996-6-1"])(
    "rejects invalid date %j",
    (birthdate) => {
      expect(about({ birthdate }).success).toBe(false);
    },
  );

  it("cleans an optional bio and limits its length", () => {
    expect(about().data?.bio).toBe(undefined);
    const ok = about({ bio: "  Walks and dumplings.\u200B  " });
    expect(ok.data?.bio).toBe("Walks and dumplings.");
    // The limit applies after cleaning, so invisible padding doesn't count.
    expect(about({ bio: `${"a".repeat(500)}\u200B\u200B` }).success).toBe(true);
    const long = about({ bio: "a".repeat(501) });
    expect(long.success).toBe(false);
    if (!long.success) expect(fieldErrors(long.error).bio).toMatch(/500/);
  });

  it("rejects implausible ages", () => {
    expect(about({ birthdate: "1900-01-01" }).success).toBe(false);
  });

  it.each(["Zoë", "Mary-Jane", "O'Brien", "Anna Maria", "Ngāio", "李"])(
    "accepts the name %j",
    (firstName) => {
      expect(about({ firstName }).success).toBe(true);
    },
  );

  it.each(["", "   ", "<script>", "Alex123", "-Alex", "a".repeat(41)])(
    "rejects the name %j",
    (firstName) => {
      expect(about({ firstName }).success).toBe(false);
    },
  );

  it("trims names", () => {
    const r = about({ firstName: "  Alex  " });
    expect(r.success && r.data.firstName).toBe("Alex");
  });

  it("accepts any combination of genders to be open to, in a fixed order", () => {
    expect(about({ openTo: ["nonbinary", "woman", "woman"] }).data?.openTo).toEqual([
      "woman",
      "nonbinary",
    ]);
    expect(about({ openTo: [] }).success).toBe(false);
  });

  it("allows up to three gender details", () => {
    expect(about({ genderDetails: ["trans_woman", "genderqueer"] }).success).toBe(true);
    expect(about({ genderDetails: ["made_up"] }).success).toBe(false);
    expect(
      about({ genderDetails: ["trans_woman", "transgender", "genderqueer", "questioning"] })
        .success,
    ).toBe(false);
  });

  it("only accepts known genders and show-me options", () => {
    expect(about({ gender: "robot" }).success).toBe(false);
    expect(about({ openTo: ["anyone"] }).success).toBe(false);
  });
});

describe("interestsSchema", () => {
  it("needs 3 to 10 distinct interests", () => {
    expect(interestsSchema.safeParse({ interestIds: [1, 2] }).success).toBe(false);
    expect(interestsSchema.safeParse({ interestIds: [1, 2, 3] }).success).toBe(true);
    expect(
      interestsSchema.safeParse({ interestIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }).success,
    ).toBe(true);
    expect(
      interestsSchema.safeParse({ interestIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }).success,
    ).toBe(false);
    expect(interestsSchema.safeParse({ interestIds: [1, 1, 2] }).success).toBe(false);
  });
});

describe("lifestyleSchema", () => {
  const blank = {
    personality: null,
    drinking: null,
    smoking: null,
    kids: null,
    bodyType: null,
    heightCm: null,
    religion: null,
    politics: null,
    valuesConsent: false,
    showValuesOnProfile: false,
  };

  it("allows every field to be skipped", () => {
    expect(lifestyleSchema.safeParse(blank).success).toBe(true);
  });

  it("requires explicit consent to store religion or politics", () => {
    const r = lifestyleSchema.safeParse({ ...blank, religion: "spiritual" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).valuesConsent).toMatch(/consent/i);
    expect(
      lifestyleSchema.safeParse({ ...blank, politics: "moderate", valuesConsent: true }).success,
    ).toBe(true);
  });

  it("requires consent before values can be shown on the profile", () => {
    expect(lifestyleSchema.safeParse({ ...blank, showValuesOnProfile: true }).success).toBe(false);
  });

  it("keeps numbers in range", () => {
    expect(lifestyleSchema.safeParse({ ...blank, personality: 101 }).success).toBe(false);
    expect(lifestyleSchema.safeParse({ ...blank, heightCm: 119 }).success).toBe(false);
    expect(lifestyleSchema.safeParse({ ...blank, heightCm: 170 }).success).toBe(true);
  });

  it("rejects unknown option values", () => {
    expect(lifestyleSchema.safeParse({ ...blank, drinking: "daily" }).success).toBe(false);
  });
});

describe("locationSchema", () => {
  it("accepts real coordinates and rejects impossible ones", () => {
    expect(locationSchema.safeParse({ latitude: -45.87, longitude: 170.5 }).success).toBe(true);
    expect(locationSchema.safeParse({ latitude: 91, longitude: 0 }).success).toBe(false);
    expect(locationSchema.safeParse({ latitude: 0, longitude: -181 }).success).toBe(false);
  });
});
