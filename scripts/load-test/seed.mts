/**
 * Fills a LOCAL database with a crowd of fake profiles for load testing (Phase 7e).
 *
 * Usage:
 *   DATABASE_URL=postgres://...localhost.../db PHOTO_STORAGE_DIR=./photo-files \
 *     node scripts/load-test/seed.mts --near you@example.com [--count 20000] [--remove]
 *
 * --near   puts the crowd around that person's location (they must have one).
 * --remove deletes the crowd instead.
 * --sign-in N --cookies file.json
 *          turns the crowd into ordinary (non-demo) people and signs in N of them,
 *          writing their session cookies for scripts/load-test/run.mts. Local only:
 *          it's what makes the crowd behave like real users for a load test.
 *
 * Refuses to run against anything but localhost: on a deployment, testers use the
 * "crowd" buttons on the demo page instead, which only work on previews.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { serializeSignedCookie } from "better-call";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import {
  addCrowdBatch,
  CROWD_BATCH,
  crowdPoolFiles,
  MAX_CROWD,
  removeCrowd,
} from "../../src/demo/crowd.ts";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
};

const url = process.env.DATABASE_URL;
if (!url || !/@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  console.error("DATABASE_URL must point at a local database.");
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: url });
const db = drizzle({ client: pool });

try {
  if (process.argv.includes("--remove")) {
    console.log(`Removed ${await removeCrowd(db)} crowd profiles.`);
  } else if (arg("sign-in")) {
    const secret = process.env.BETTER_AUTH_SECRET;
    const out = arg("cookies");
    if (!secret || !out) throw new Error("Needs BETTER_AUTH_SECRET and --cookies <file>.");
    await db.execute(sql`update profiles set is_demo = false where user_id like 'crowd_%'`);
    await db.execute(sql`delete from sessions where user_id like 'crowd_%'`);
    const { rows } = await db.execute(sql`
      select user_id from profiles
      where user_id like 'crowd_%' and last_active_at > now() - interval '30 days'
      order by random() limit ${Number(arg("sign-in"))}`);
    const cookies: string[] = [];
    for (const row of rows) {
      const token = randomBytes(24).toString("base64url");
      await db.execute(sql`
        insert into sessions (id, token, user_id, expires_at)
        values (${randomUUID()}, ${token}, ${String(row.user_id)}, now() + interval '1 day')`);
      cookies.push(
        (await serializeSignedCookie("better-auth.session_token", token, secret)).split(";")[0],
      );
    }
    await writeFile(out, JSON.stringify(cookies));
    console.log(`Signed in ${cookies.length} crowd members; cookies in ${out}.`);
  } else {
    const email = arg("near");
    const { rows } = await db.execute(sql`
      select p.user_id, ST_Y(p.location) lat, ST_X(p.location) lng
      from profiles p join users u on u.id = p.user_id
      where u.email = ${email ?? ""} and p.location is not null`);
    if (!rows[0]) throw new Error("Pass --near with the email of someone who has a location.");
    const centre = { lat: Number(rows[0].lat), lng: Number(rows[0].lng) };
    const target = Math.min(Number(arg("count") ?? MAX_CROWD), MAX_CROWD);

    let total = 0;
    while (total < target) {
      const started = performance.now();
      total = await addCrowdBatch(db, {
        centre,
        count: Math.min(CROWD_BATCH, target - total),
        likedUserId: String(rows[0].user_id),
      });
      console.log(`${total} people (${Math.round(performance.now() - started)} ms)`);
      if (total >= MAX_CROWD) break;
    }

    const dir = process.env.PHOTO_STORAGE_DIR;
    if (dir) {
      for (const file of await crowdPoolFiles()) {
        const path = join(dir, file.path);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, file.body);
      }
      console.log("Wrote the shared photo pool.");
    }
  }
} finally {
  await pool.end();
}
