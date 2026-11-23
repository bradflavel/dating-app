import { describe, expect, it } from "vitest";
import { securityHeaders } from "./security-headers";

const header = (key: string) =>
  securityHeaders.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value;

describe("securityHeaders", () => {
  it("forbids the app being framed (clickjacking)", () => {
    expect(header("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(header("X-Frame-Options")).toBe("DENY");
  });

  it("disables MIME sniffing", () => {
    expect(header("X-Content-Type-Options")).toBe("nosniff");
  });

  it("enforces HTTPS for at least a year", () => {
    const maxAge = Number(header("Strict-Transport-Security")?.match(/max-age=(\d+)/)?.[1]);
    expect(maxAge).toBeGreaterThanOrEqual(31536000);
  });

  it("disables the microphone and limits camera/geolocation to our own origin", () => {
    const policy = header("Permissions-Policy");
    expect(policy).toContain("microphone=()");
    expect(policy).toContain("camera=(self)");
    expect(policy).toContain("geolocation=(self)");
  });

  it("has no duplicate header keys", () => {
    const keys = securityHeaders.map((h) => h.key.toLowerCase());
    expect(new Set(keys).size).toBe(keys.length);
  });
});
