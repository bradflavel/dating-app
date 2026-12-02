// @vitest-environment node
import { describe, expect, it } from "vitest";
import { cspDirectives, cspHeader } from "./csp";
import { securityHeaders } from "./security-headers";

describe("Content Security Policy (ADR 0034)", () => {
  const policy = cspDirectives();

  it("runs scripts only from this site or inline, never from another host", () => {
    expect(policy["script-src"]).toEqual(["'self'", "'unsafe-inline'"]);
  });

  it("allows eval only in development", () => {
    expect(policy["script-src"]).not.toContain("'unsafe-eval'");
    expect(cspDirectives(true)["script-src"]).toContain("'unsafe-eval'");
  });

  it("keeps connections, images and fonts to this site (plus Ably and map images)", () => {
    expect(policy["default-src"]).toEqual(["'self'"]);
    expect(policy["connect-src"][0]).toBe("'self'");
    expect(policy["connect-src"].slice(1).every((h) => /ably/.test(h))).toBe(true);
    expect(policy["img-src"]).toEqual(["'self'", "blob:", "data:", "https://api.maptiler.com"]);
    // MapTiler only ever sends images: scripts and connections stay on this site.
    expect(policy["script-src"].join(" ")).not.toMatch(/maptiler/);
    expect(policy["connect-src"].join(" ")).not.toMatch(/maptiler/);
    expect(policy["font-src"]).toEqual(["'self'"]);
  });

  it("blocks framing, plugins, base hijacking and foreign form targets", () => {
    expect(policy["frame-ancestors"]).toEqual(["'none'"]);
    expect(policy["frame-src"]).toEqual(["'none'"]);
    expect(policy["object-src"]).toEqual(["'none'"]);
    expect(policy["base-uri"]).toEqual(["'self'"]);
    expect(policy["form-action"]).toEqual(["'self'"]);
  });

  it("reports violations to the app's own endpoint", () => {
    expect(policy["report-uri"]).toEqual(["/api/csp-report"]);
  });

  it("is written as one header line", () => {
    expect(cspHeader()).toMatch(/^default-src 'self'; script-src 'self' 'unsafe-inline';/);
    expect(cspHeader()).not.toContain("\n");
  });

  it("is enforced on every response, with no report-only copy", () => {
    const value = (key: string) => securityHeaders.find((h) => h.key === key)?.value;
    expect(value("Content-Security-Policy")).toBe(cspHeader());
    expect(value("Content-Security-Policy-Report-Only")).toBeUndefined();
    // Framing stays blocked: the full policy includes the old short one.
    expect(value("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(value("Content-Security-Policy")).toContain("object-src 'none'");
    expect(value("Content-Security-Policy")).toContain("base-uri 'self'");
  });
});
