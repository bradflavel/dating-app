// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { locationChangeLimit } from "./location-limit";

afterEach(() => vi.unstubAllEnvs());

describe("locationChangeLimit", () => {
  it("allows 30 location updates and 30 travel moves a day in production", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(locationChangeLimit("home")).toBe(30);
    expect(locationChangeLimit("travel")).toBe(30);
  });

  it("is generous on previews, where it only gets in the way of testing", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(locationChangeLimit("home")).toBe(100);
    expect(locationChangeLimit("travel")).toBe(100);
  });
});
