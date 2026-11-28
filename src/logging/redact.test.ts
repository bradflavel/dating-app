import { describe, expect, it } from "vitest";
import { redact } from "./redact";

describe("redact", () => {
  it("replaces a database error with one that has no query values", () => {
    const error = Object.assign(
      new Error('Failed query: update "profiles" set "religion" = $1\nparams: christian,u1'),
      {
        query: 'update "profiles" set "religion" = $1',
        params: ["christian", "u1"],
        cause: { code: "23505", constraint: "profiles_pkey" },
      },
    );
    const safe = redact(error) as Error;
    expect(safe.message).toBe("Database query failed (23505 profiles_pkey)");
    expect(String(safe.stack)).not.toContain("christian");
  });

  it("strips query values from wrapped messages and leaves other logs alone", () => {
    const wrapped = new Error("Failed query: select 1\nparams: secret@example.com");
    expect((redact(wrapped) as Error).message).toBe("Failed query: select 1\nparams: [redacted]");
    expect(redact("Push to a device failed with status 500")).toBe(
      "Push to a device failed with status 500",
    );
  });
});
