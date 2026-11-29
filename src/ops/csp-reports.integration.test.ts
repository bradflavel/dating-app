// @vitest-environment node
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { POST } from "@/app/api/csp-report/route";
import { getDb, resetDbForTests } from "@/db/client";
import { cspReports } from "@/db/schema";
import { resetServerEnvForTests } from "@/env";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import {
  forgetOldViolations,
  MAX_REPORT_KINDS,
  parseReports,
  recentViolations,
  recordViolations,
} from "./csp-reports";

const adminUrl = process.env.TEST_DATABASE_URL;

describe("parsing reports", () => {
  it("reads both formats and keeps only directive, origin and an anonymised path", () => {
    const legacy = {
      "csp-report": {
        "document-uri":
          "https://app.example/people/3f2b8c4e-1a2b-4c3d-9e8f-1234567890ab?token=secret",
        "violated-directive": "script-src-elem",
        "blocked-uri": "https://evil.example/steal.js?c=secret",
      },
    };
    const modern = [
      {
        type: "csp-violation",
        body: {
          documentURL: "https://app.example/chats",
          effectiveDirective: "img-src",
          blockedURL: "data:image/png;base64,AAA",
        },
      },
      { type: "deprecation", body: {} },
    ];
    expect(parseReports(legacy)).toEqual([
      { directive: "script-src-elem", blocked: "https://evil.example", page: "/people/:id" },
    ]);
    expect(parseReports(modern)).toEqual([
      { directive: "img-src", blocked: "data", page: "/chats" },
    ]);
    expect(
      parseReports({
        "csp-report": {
          "violated-directive": "inline",
          "blocked-uri": "inline",
          "document-uri": "x",
        },
      }),
    ).toEqual([{ directive: "inline", blocked: "inline", page: "other" }]);
    expect(parseReports("nonsense")).toEqual([]);
  });
});

describe.skipIf(!adminUrl)("storing reports (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
  }, 60_000);

  afterEach(async () => {
    await getDb().delete(cspReports);
  });

  afterAll(async () => {
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  const post = (body: string) =>
    POST(new Request("http://localhost/api/csp-report", { method: "POST", body }));

  it("counts repeats of the same violation, through the endpoint", async () => {
    const report = JSON.stringify({
      "csp-report": {
        "document-uri": "https://a.example/discover",
        "violated-directive": "connect-src",
        "blocked-uri": "https://x.example/a",
      },
    });
    expect((await post(report)).status).toBe(204);
    expect((await post(report)).status).toBe(204);
    expect((await post("not json")).status).toBe(400);
    expect((await post("x".repeat(70_000))).status).toBe(413);
    expect(await recentViolations()).toMatchObject([
      { directive: "connect-src", blocked: "https://x.example", page: "/discover", count: 2 },
    ]);
  });

  it("stops taking new kinds of report at the cap, but keeps counting known ones", async () => {
    const values = Array.from({ length: MAX_REPORT_KINDS }, (_, i) => ({
      directive: "img-src",
      blocked: `https://h${i}.example`,
      page: "/",
    }));
    await getDb().insert(cspReports).values(values);
    await recordViolations([
      { directive: "img-src", blocked: "https://new.example", page: "/" },
      { directive: "img-src", blocked: "https://h0.example", page: "/" },
    ]);
    const [{ kinds }] = await getDb()
      .select({ kinds: sql<number>`count(*)::int` })
      .from(cspReports);
    expect(kinds).toBe(MAX_REPORT_KINDS);
    const [h0] = await getDb()
      .select()
      .from(cspReports)
      .where(sql`${cspReports.blocked} = 'https://h0.example'`);
    expect(h0.count).toBe(2);
  });

  it("forgets violations not seen for 30 days", async () => {
    await recordViolations([{ directive: "img-src", blocked: "data", page: "/" }]);
    await getDb()
      .update(cspReports)
      .set({ lastSeen: sql`now() - interval '31 days'` });
    expect(await forgetOldViolations()).toBe(1);
  });
});
