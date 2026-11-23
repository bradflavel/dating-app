// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetServerEnvForTests, serverEnv } from "./env";

describe("serverEnv", () => {
  const original = process.env.DATABASE_URL;
  beforeEach(() => resetServerEnvForTests());
  afterEach(() => {
    if (original === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = original;
    resetServerEnvForTests();
  });

  it("accepts a postgres connection string", () => {
    process.env.DATABASE_URL = "postgresql://user:pass@host/db?sslmode=require";
    expect(serverEnv().DATABASE_URL).toBe("postgresql://user:pass@host/db?sslmode=require");
  });

  it("rejects a missing DATABASE_URL with a message naming the variable", () => {
    delete process.env.DATABASE_URL;
    expect(() => serverEnv()).toThrow(/DATABASE_URL/);
  });

  it("never includes the secret value in validation errors", () => {
    process.env.DATABASE_URL = "mysql://user:super-secret-password@host/db";
    expect(() => serverEnv()).toThrow(/DATABASE_URL/);
    try {
      serverEnv();
    } catch (e) {
      expect(String(e)).not.toContain("super-secret-password");
    }
  });
});
