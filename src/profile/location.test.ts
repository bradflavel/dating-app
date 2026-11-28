// @vitest-environment node
import { describe, expect, it } from "vitest";
import { coarsen, privateOffset, storedPosition } from "./data";

const metresBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = 6_371_000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
};

describe("stored locations (ADR 0018, ADR 0031)", () => {
  const home = { lat: -45.87412, lng: 170.50381 };

  it("shifts each person by a fixed 400–1,000 m in their own direction", () => {
    const people = ["alex", "maya", "sam", "zoe", "ben"];
    const offsets = people.map((id) => privateOffset(id));
    for (const o of offsets) {
      const metres = Math.hypot(o.north, o.east);
      expect(metres).toBeGreaterThanOrEqual(400);
      expect(metres).toBeLessThanOrEqual(1000);
    }
    expect(new Set(offsets.map((o) => o.north.toFixed(3))).size).toBe(people.length);
    // The same person always gets the same shift, so measuring more doesn't average it out.
    expect(privateOffset("alex")).toEqual(privateOffset("alex"));
  });

  it("stores a rounded point near, but not at, where someone really is", () => {
    const stored = storedPosition("alex", home.lat, home.lng);
    expect(stored.lat).toBe(coarsen(stored.lat));
    expect(stored.lng).toBe(coarsen(stored.lng));
    // Within the shift plus half a grid cell either way, and not simply the rounded point.
    expect(metresBetween(home, stored)).toBeLessThan(1000 + 800);
    expect(storedPosition("alex", home.lat, home.lng)).toEqual(stored);
    const differs = ["alex", "maya", "sam", "zoe", "ben"].some((id) => {
      const s = storedPosition(id, home.lat, home.lng);
      return s.lat !== coarsen(home.lat) || s.lng !== coarsen(home.lng);
    });
    expect(differs).toBe(true);
  });

  it("stays a valid coordinate near the poles and the date line", () => {
    for (const id of ["a", "b", "c", "d"]) {
      const north = storedPosition(id, 89.999, 179.999);
      expect(north.lat).toBeLessThanOrEqual(90);
      expect(Math.abs(north.lng)).toBeLessThanOrEqual(180);
    }
  });
});
