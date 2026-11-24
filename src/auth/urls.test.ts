// @vitest-environment node
import { describe, expect, it } from "vitest";
import { resolveAuthUrls } from "./urls";

const PROD = "dating-app-seven-teal.vercel.app";

describe("resolveAuthUrls", () => {
  it("uses the production domain in production", () => {
    expect(
      resolveAuthUrls({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: PROD }),
    ).toEqual({
      baseURL: `https://${PROD}`,
      productionURL: `https://${PROD}`,
      trustedOrigins: [`https://${PROD}`],
    });
  });

  it("uses the deployment URL on previews and proxies OAuth through production", () => {
    const urls = resolveAuthUrls({
      VERCEL_ENV: "preview",
      VERCEL_PROJECT_PRODUCTION_URL: PROD,
      VERCEL_URL: "dating-abc123-team.vercel.app",
      VERCEL_BRANCH_URL: "dating-app-git-feat-auth-team.vercel.app",
    });
    expect(urls.baseURL).toBe("https://dating-abc123-team.vercel.app");
    expect(urls.productionURL).toBe(`https://${PROD}`);
    expect(urls.trustedOrigins).toEqual([
      "https://dating-abc123-team.vercel.app",
      "https://dating-app-git-feat-auth-team.vercel.app",
    ]);
  });

  it("never trusts other origins on previews", () => {
    const urls = resolveAuthUrls({
      VERCEL_ENV: "preview",
      VERCEL_PROJECT_PRODUCTION_URL: PROD,
      VERCEL_URL: "dating-abc123-team.vercel.app",
    });
    expect(urls.trustedOrigins).toEqual(["https://dating-abc123-team.vercel.app"]);
  });

  it("falls back to BETTER_AUTH_URL, then localhost, outside Vercel", () => {
    expect(resolveAuthUrls({ BETTER_AUTH_URL: "http://localhost:4000" }).baseURL).toBe(
      "http://localhost:4000",
    );
    expect(resolveAuthUrls({}).baseURL).toBe("http://localhost:3000");
  });

  it("fails loudly if Vercel's system variables are missing", () => {
    expect(() => resolveAuthUrls({ VERCEL_ENV: "production" })).toThrow(/PRODUCTION_URL/);
    expect(() => resolveAuthUrls({ VERCEL_ENV: "preview" })).toThrow(/VERCEL_URL/);
  });
});
