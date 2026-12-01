// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { locationChangeLimit } from "./location-limit";

afterEach(() => vi.unstubAllEnvs());

describe("locationChangeLimit", () => {
  it("allows 6 home moves and 12 travel moves a day in production", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(locationChangeLimit("home")).toBe(6);
    expect(locationChangeLimit("travel")).toBe(12);
  });

  it("is generous on previews, where it only gets in the way of testing", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(locationChangeLimit("home")).toBe(100);
    expect(locationChangeLimit("travel")).toBe(100);
  });
});
