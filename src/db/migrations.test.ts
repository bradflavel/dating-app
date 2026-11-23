// @vitest-environment node
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { promisify } from "node:util";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const run = promisify(execFile);
const adminUrl = process.env.TEST_DATABASE_URL;

/**
 * Applies every migration to a brand-new, empty database using the real migrate
 * script, exactly as the deploy pipeline does. Requires a role that can create
 * databases and extensions (true for the CI Postgres service).
 */
describe.skipIf(!adminUrl)("migrations", () => {
  const dbName = `migrate_test_${randomBytes(4).toString("hex")}`;
  let freshUrl = "";

  beforeAll(async () => {
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`create database ${dbName}`);
    await admin.end();
    const u = new URL(adminUrl!);
    u.pathname = `/${dbName}`;
    freshUrl = u.toString();
  });

  afterAll(async () => {
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`drop database if exists ${dbName} with (force)`);
    await admin.end();
  });

  it("apply cleanly to an empty database, twice (idempotent)", async () => {
    const env = { ...process.env, DATABASE_URL_UNPOOLED: freshUrl };
    for (let i = 0; i < 2; i++) {
      const { stdout } = await run(process.execPath, ["scripts/migrate.mts"], { env });
      expect(stdout).toContain("migrations applied");
      expect(stdout).not.toContain(freshUrl);
    }
    const client = new pg.Client({ connectionString: freshUrl });
    await client.connect();
    const { rows } = await client.query<{ extname: string }>(
      "select extname from pg_extension where extname in ('postgis', 'pg_trgm') order by extname",
    );
    await client.end();
    expect(rows.map((r) => r.extname)).toEqual(["pg_trgm", "postgis"]);
  }, 60_000);
});
