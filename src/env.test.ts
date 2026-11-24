// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { authEnv, resetServerEnvForTests, serverEnv } from "./env";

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

describe("authEnv", () => {
  const keys = ["BETTER_AUTH_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  beforeEach(() => resetServerEnvForTests());
  afterEach(() => {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    resetServerEnvForTests();
  });

  it("accepts a complete auth configuration", () => {
    Object.assign(process.env, {
      BETTER_AUTH_SECRET: "s".repeat(32),
      GOOGLE_CLIENT_ID: "id.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "google-secret",
    });
    expect(authEnv().GOOGLE_CLIENT_ID).toBe("id.apps.googleusercontent.com");
  });

  it("rejects a short auth secret without revealing it", () => {
    Object.assign(process.env, {
      BETTER_AUTH_SECRET: "too-short-secret",
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "google-secret",
    });
    expect(() => authEnv()).toThrow(/BETTER_AUTH_SECRET: must be at least 32 characters/);
    try {
      authEnv();
    } catch (e) {
      expect(String(e)).not.toContain("too-short-secret");
    }
  });

  it("names every missing Google variable", () => {
    process.env.BETTER_AUTH_SECRET = "s".repeat(32);
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    expect(() => authEnv()).toThrow(/GOOGLE_CLIENT_ID.*GOOGLE_CLIENT_SECRET/);
  });

  it("is independent of the database variables", () => {
    Object.assign(process.env, {
      BETTER_AUTH_SECRET: "s".repeat(32),
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
    });
    delete process.env.DATABASE_URL;
    expect(() => authEnv()).not.toThrow();
  });
});
