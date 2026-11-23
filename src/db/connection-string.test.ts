// @vitest-environment node
import { describe, expect, it } from "vitest";
import { withStrictTls } from "./connection-string";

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
