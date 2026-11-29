import { inspect } from "node:util";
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

  it("redacts a database error wrapped inside another library's error", () => {
    const query = Object.assign(
      new Error('Failed query: select * from "sessions" where "token" = $1\nparams: tok_secret'),
      {
        query: 'select * from "sessions" where "token" = $1',
        params: ["tok_secret"],
        cause: { code: "28P01" },
      },
    );
    const apiError = new Error("Failed to get session", { cause: query });
    apiError.name = "APIError";

    const safe = redact(apiError) as Error;
    expect(safe.message).toBe("Failed to get session");
    expect(safe.name).toBe("APIError");
    expect((safe.cause as Error).message).toBe("Database query failed (28P01)");
    // What console.error would print, causes included.
    expect(inspect(safe, { depth: 10 })).not.toContain("tok_secret");
    expect(inspect(apiError, { depth: 10 })).toContain("tok_secret"); // the test's premise
    // Errors with nothing to hide are passed through unchanged.
    const plain = new Error("Push failed", { cause: new Error("timeout") });
    expect(redact(plain)).toBe(plain);
  });
});
