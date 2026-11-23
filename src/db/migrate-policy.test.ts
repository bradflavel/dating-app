// @vitest-environment node
import { describe, expect, it } from "vitest";
import { deployMigrationDecision } from "./migrate-policy";

describe("deployMigrationDecision", () => {
  it("migrates production deployments", () => {
    expect(deployMigrationDecision({ VERCEL_ENV: "production" }).run).toBe(true);
  });

  it("does not migrate previews that share the production database (the default)", () => {
    const d = deployMigrationDecision({ VERCEL_ENV: "preview" });
    expect(d.run).toBe(false);
    expect(d.reason).toMatch(/PREVIEW_DATABASE_BRANCHING/);
  });

  it("migrates previews once each has its own database branch", () => {
    expect(
      deployMigrationDecision({ VERCEL_ENV: "preview", PREVIEW_DATABASE_BRANCHING: "true" }).run,
    ).toBe(true);
  });

  it.each(["1", "yes", "TRUE", ""])("treats PREVIEW_DATABASE_BRANCHING=%j as off", (value) => {
    expect(
      deployMigrationDecision({ VERCEL_ENV: "preview", PREVIEW_DATABASE_BRANCHING: value }).run,
    ).toBe(false);
  });

  it.each([undefined, "development"])("never migrates outside a Vercel deployment (%s)", (env) => {
    expect(deployMigrationDecision({ VERCEL_ENV: env }).run).toBe(false);
  });
});
