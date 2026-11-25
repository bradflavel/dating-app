// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { isModerator } from "./moderators";

const saved = process.env.MODERATOR_EMAILS;
afterEach(() => {
  if (saved === undefined) delete process.env.MODERATOR_EMAILS;
  else process.env.MODERATOR_EMAILS = saved;
});

describe("isModerator", () => {
  it("is nobody when the setting is missing or empty", () => {
    delete process.env.MODERATOR_EMAILS;
    expect(isModerator("a@example.com")).toBe(false);
    process.env.MODERATOR_EMAILS = " , ";
    expect(isModerator("a@example.com")).toBe(false);
    expect(isModerator("")).toBe(false);
    expect(isModerator(null)).toBe(false);
  });

  it("matches listed emails exactly, ignoring case and spaces", () => {
    process.env.MODERATOR_EMAILS = "Mod@Example.com, other@example.com";
    expect(isModerator("mod@example.com")).toBe(true);
    expect(isModerator(" OTHER@example.com ")).toBe(true);
    expect(isModerator("mod@example.co")).toBe(false);
    expect(isModerator("evilmod@example.com")).toBe(false);
  });
});
