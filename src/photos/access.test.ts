// @vitest-environment node
import { describe, expect, it } from "vitest";
import { canViewPhotos } from "./access";

describe("canViewPhotos", () => {
  it("lets people see their own photos", () => {
    expect(canViewPhotos("user-a", "user-a")).toBe(true);
  });

  it("doesn't let anyone else see them yet", () => {
    expect(canViewPhotos("user-b", "user-a")).toBe(false);
    expect(canViewPhotos("", "user-a")).toBe(false);
  });
});
