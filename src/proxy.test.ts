// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "./proxy";

const request = (path: string, cookie?: string) =>
  new NextRequest(`https://example.com${path}`, {
    headers: cookie ? { cookie: `better-auth.session_token=${cookie}` } : {},
  });

describe("proxy", () => {
  it("sends a fresh nonce policy with every page (report-only for now)", () => {
    const a = proxy(request("/")).headers.get("content-security-policy-report-only");
    const b = proxy(request("/")).headers.get("content-security-policy-report-only");
    expect(a).toMatch(/script-src 'self' 'nonce-[^']+'/);
    expect(a).not.toBe(b);
    expect(a).toContain("report-uri /api/csp-report");
  });

  it("sends signed-out visitors from signed-in pages to the welcome page", () => {
    const response = proxy(request("/discover"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://example.com/");
    expect(proxy(request("/how-matching-works")).status).toBe(200);
  });

  it("lets anyone with a session cookie through to the page, which checks it properly", () => {
    expect(proxy(request("/discover", "some-token")).status).toBe(200);
  });
});
