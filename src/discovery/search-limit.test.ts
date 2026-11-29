import { beforeEach, describe, expect, it, vi } from "vitest";

const consumeRateLimit = vi.fn();
vi.mock("@/rate-limit", () => ({ consumeRateLimit }));
const { countDiscoverSearch, SEARCHES_PER_HOUR } = await import("./search-limit");

describe("Discover search limit", () => {
  beforeEach(() => {
    consumeRateLimit.mockReset();
    consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 10, retryAfterSeconds: 0 });
  });

  it("counts each visit to Discover against the hourly limit", async () => {
    await countDiscoverSearch("u1", new Headers());
    expect(consumeRateLimit).toHaveBeenCalledWith("discover:u1", SEARCHES_PER_HOUR, 3600);
  });

  it("doesn't count the refresh after a like, pass or view change", async () => {
    const result = await countDiscoverSearch("u1", new Headers({ "next-action": "abc123" }));
    expect(result.allowed).toBe(true);
    expect(consumeRateLimit).not.toHaveBeenCalled();
  });
});
