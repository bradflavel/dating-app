// @vitest-environment node
import { describe, expect, it } from "vitest";
import { discoverParamsSchema, filtersSchema } from "./validation";

const valid = { genders: ["woman"], ageMin: 25, ageMax: 35, maxDistanceKm: 25 };

describe("filtersSchema", () => {
  it("accepts sensible filters", () => {
    expect(filtersSchema.safeParse(valid).success).toBe(true);
    expect(filtersSchema.safeParse({ ...valid, ageMin: 30, ageMax: 30 }).success).toBe(true);
  });

  it("only accepts the fixed distance steps", () => {
    expect(filtersSchema.safeParse({ ...valid, maxDistanceKm: 7 }).success).toBe(false);
    expect(filtersSchema.safeParse({ ...valid, maxDistanceKm: 0 }).success).toBe(false);
  });

  it("keeps ages adult and in order", () => {
    expect(filtersSchema.safeParse({ ...valid, ageMin: 17 }).success).toBe(false);
    expect(filtersSchema.safeParse({ ...valid, ageMax: 101 }).success).toBe(false);
    expect(filtersSchema.safeParse({ ...valid, ageMin: 40, ageMax: 30 }).success).toBe(false);
  });
});

describe("discoverParamsSchema", () => {
  it("falls back to defaults for anything unexpected", () => {
    expect(discoverParamsSchema.parse({})).toEqual({ sort: "common", page: 1 });
    expect(discoverParamsSchema.parse({ sort: "hotness", page: "999" })).toEqual({
      sort: "common",
      page: 1,
    });
    expect(discoverParamsSchema.parse({ sort: "nearest", page: "3" })).toEqual({
      sort: "nearest",
      page: 3,
    });
  });
});
