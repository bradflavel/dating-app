// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetServerEnvForTests } from "@/env";
import { resetDbForTests } from "./client";
import { checkDatabase } from "./health";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe("checkDatabase", () => {
  const original = process.env.DATABASE_URL;
  afterEach(async () => {
    await resetDbForTests();
    resetServerEnvForTests();
    if (original === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = original;
    vi.restoreAllMocks();
  });

  it("reports unavailable (without throwing) when DATABASE_URL is missing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    delete process.env.DATABASE_URL;
    await expect(checkDatabase()).resolves.toBe("unavailable");
  });

  it("reports unavailable when the database can't be reached, and logs no connection details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    process.env.DATABASE_URL = "postgresql://user:hunter2@127.0.0.1:1/nope";
    await expect(checkDatabase()).resolves.toBe("unavailable");
    expect(JSON.stringify(log.mock.calls)).not.toContain("hunter2");
    expect(JSON.stringify(log.mock.calls)).not.toContain("127.0.0.1");
  });

  it.skipIf(!testDatabaseUrl)("reports connected against a real Postgres", async () => {
    process.env.DATABASE_URL = testDatabaseUrl;
    await expect(checkDatabase()).resolves.toBe("connected");
  });
});
