// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { isDemoTester } from "./testers";

const saved = process.env.DEMO_TESTER_EMAILS;
afterEach(() => {
  if (saved === undefined) delete process.env.DEMO_TESTER_EMAILS;
  else process.env.DEMO_TESTER_EMAILS = saved;
});

describe("isDemoTester", () => {
  it("is nobody when the setting is missing or empty", () => {
    delete process.env.DEMO_TESTER_EMAILS;
    expect(isDemoTester("a@example.com")).toBe(false);
    process.env.DEMO_TESTER_EMAILS = " , ";
    expect(isDemoTester("a@example.com")).toBe(false);
    expect(isDemoTester("")).toBe(false);
  });

  it("matches listed emails exactly, ignoring case and spaces", () => {
    process.env.DEMO_TESTER_EMAILS = "Tester@Example.com, second@example.com";
    expect(isDemoTester("tester@example.com")).toBe(true);
    expect(isDemoTester("second@example.com")).toBe(true);
    expect(isDemoTester("tester@example.co")).toBe(false);
    expect(isDemoTester("evil+tester@example.com")).toBe(false);
    expect(isDemoTester(null)).toBe(false);
  });
});
