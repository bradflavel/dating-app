// @vitest-environment node
import webpush from "web-push";
import { describe, expect, it } from "vitest";
import { makePushKeys } from "./make-keys";

describe("makePushKeys", () => {
  it("makes keys web-push accepts, different every time", async () => {
    const a = await makePushKeys();
    const b = await makePushKeys();
    expect(a.privateKey).not.toBe(b.privateKey);
    // Throws if either key has the wrong length or encoding.
    expect(() =>
      webpush.setVapidDetails("https://example.com", a.publicKey, a.privateKey),
    ).not.toThrow();
    expect(a.publicKey).toMatch(/^[A-Za-z0-9_-]{87}$/);
    expect(a.privateKey).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
