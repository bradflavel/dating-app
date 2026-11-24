// @vitest-environment node
import { describe, expect, it } from "vitest";
import { distanceLabel } from "./distance";

describe("distanceLabel", () => {
  it.each([
    [0, "Under 2 km"],
    [1999, "Under 2 km"],
    [2000, "Under 5 km"],
    [4999, "Under 5 km"],
    [9999, "Under 10 km"],
    [10_000, "About 10 km"],
    [10_001, "About 15 km"],
    [23_400, "About 25 km"],
    [99_000, "About 100 km"],
    [100_000, "About 100 km"],
    [140_000, "About 150 km"],
  ])("describes %i m as %j", (meters, label) => {
    expect(distanceLabel(meters)).toBe(label);
  });

  it("never reveals more than a 5 km bucket beyond 10 km", () => {
    const labels = new Set(Array.from({ length: 4000 }, (_, i) => distanceLabel(10_000 + i * 10)));
    expect(labels.size).toBeLessThanOrEqual(9);
  });
});
