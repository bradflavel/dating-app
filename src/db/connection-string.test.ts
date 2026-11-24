// @vitest-environment node
import { describe, expect, it } from "vitest";
import { databaseEndpoint, withStrictTls } from "./connection-string";

const mode = (s: string) => new URL(s).searchParams.get("sslmode");

describe("withStrictTls", () => {
  it.each(["require", "prefer", "verify-ca"])("upgrades sslmode=%s to verify-full", (m) => {
    expect(mode(withStrictTls(`postgresql://u:p@ep-x.neon.tech/db?sslmode=${m}`))).toBe(
      "verify-full",
    );
  });

  it("keeps other parameters, such as Neon's channel_binding", () => {
    const out = new URL(
      withStrictTls("postgresql://u:p@ep-x.neon.tech/db?sslmode=require&channel_binding=require"),
    );
    expect(out.searchParams.get("channel_binding")).toBe("require");
    expect(out.searchParams.get("sslmode")).toBe("verify-full");
  });

  it("preserves credentials, host and database", () => {
    const out = new URL(
      withStrictTls("postgresql://user:p%40ss@ep-x.neon.tech:5432/neondb?sslmode=require"),
    );
    expect([out.username, out.password, out.host, out.pathname]).toEqual([
      "user",
      "p%40ss",
      "ep-x.neon.tech:5432",
      "/neondb",
    ]);
  });

  it.each([
    "postgres://app:app@localhost:5432/dating_test",
    "postgres://app:app@localhost:5432/dating_test?sslmode=disable",
    "postgresql://u:p@host/db?sslmode=verify-full",
  ])("leaves %s unchanged", (s) => {
    expect(mode(withStrictTls(s))).toBe(new URL(s).searchParams.get("sslmode"));
  });

  it("returns malformed strings untouched so the driver reports them", () => {
    expect(withStrictTls("not a url")).toBe("not a url");
  });
});

describe("databaseEndpoint", () => {
  it("names the Neon endpoint, for pooled and direct connections alike", () => {
    const direct =
      "postgresql://user:secret@ep-cool-darkness-a1b2c3.ap-southeast-2.aws.neon.tech/db?sslmode=require";
    const pooled =
      "postgresql://user:secret@ep-cool-darkness-a1b2c3-pooler.ap-southeast-2.aws.neon.tech/db";
    expect(databaseEndpoint(direct)).toBe("ep-cool-darkness-a1b2c3");
    expect(databaseEndpoint(pooled)).toBe("ep-cool-darkness-a1b2c3");
  });

  it("never includes credentials or other hosts", () => {
    const label = databaseEndpoint("postgres://app:hunter2@localhost:5432/dating");
    expect(label).toBe("not a Neon host");
    expect(databaseEndpoint("not a url")).not.toContain("not a url");
    expect(databaseEndpoint("postgresql://u:hunter2@ep-x.example.com/db")).not.toContain("hunter2");
  });
});
