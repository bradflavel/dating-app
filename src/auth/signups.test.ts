// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { signupAllowed } from "./signups";

const saved = process.env.SIGNUP_ALLOWED_EMAILS;
afterEach(() => {
  if (saved === undefined) delete process.env.SIGNUP_ALLOWED_EMAILS;
  else process.env.SIGNUP_ALLOWED_EMAILS = saved;
});

describe("signupAllowed", () => {
  it("lets nobody in when the setting is missing or empty", () => {
    delete process.env.SIGNUP_ALLOWED_EMAILS;
    expect(signupAllowed("a@example.com")).toBe(false);
    process.env.SIGNUP_ALLOWED_EMAILS = "";
    expect(signupAllowed("a@example.com")).toBe(false);
    process.env.SIGNUP_ALLOWED_EMAILS = " , ";
    expect(signupAllowed("a@example.com")).toBe(false);
    expect(signupAllowed("")).toBe(false);
  });

  it("matches listed emails exactly, ignoring case and spaces", () => {
    process.env.SIGNUP_ALLOWED_EMAILS = " Friend@Example.com ,second@example.com";
    expect(signupAllowed("friend@example.com")).toBe(true);
    expect(signupAllowed("FRIEND@EXAMPLE.COM ")).toBe(true);
    expect(signupAllowed("second@example.com")).toBe(true);
    expect(signupAllowed("friend@example.co")).toBe(false);
    expect(signupAllowed("other+friend@example.com")).toBe(false);
    expect(signupAllowed(null)).toBe(false);
    expect(signupAllowed(undefined)).toBe(false);
  });
});
