/**
 * A small load test (Phase 7e): virtual people browse the app at the same time, the way
 * a real session does, and the time of every request is recorded by route.
 *
 * Each virtual person, in a loop: opens Discover, loads the photos on it, opens two
 * profiles, then Likes, Chats and one chat. Each loop signs in as a different crowd
 * member, so per-person rate limits behave as they would for real people.
 *
 * Usage (after seed.mts --sign-in):
 *   node scripts/load-test/run.mts --base http://localhost:3000 --cookies cookies.json \
 *     [--concurrency 10,25,50] [--seconds 30] [--out results.json]
 */
import { readFile, writeFile } from "node:fs/promises";

const arg = (name: string, fallback?: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
};
const base = arg("base", "http://localhost:3000")!;
const cookies: string[] = JSON.parse(await readFile(arg("cookies")!, "utf8"));
const levels = arg("concurrency", "10,25,50")!.split(",").map(Number);
const seconds = Number(arg("seconds", "30"));

type Sample = { route: string; ms: number; ok: boolean };

const routeOf = (path: string) =>
  path
    .replace(/^\/photos\/[^/]+\/(\w+)$/, "/photos/:id/$1")
    .replace(/^\/(people|chat)\/[^/?]+/, "/$1/:id");

const unique = (html: string, pattern: RegExp) => [
  ...new Set([...html.matchAll(pattern)].map((m) => m[1])),
];

async function get(path: string, cookie: string, samples: Sample[]): Promise<string> {
  const started = performance.now();
  let ok = false;
  let body = "";
  try {
    const res = await fetch(base + path, { headers: { cookie }, redirect: "manual" });
    body = await res.text();
    ok = res.status === 200;
  } catch {
    ok = false;
  }
  samples.push({ route: routeOf(path), ms: performance.now() - started, ok });
  return body;
}

async function browse(cookie: string, samples: Sample[]) {
  const discover = await get("/discover", cookie, samples);
  const photos = unique(discover, /\/photos\/([0-9a-f-]{36}\/thumb)/g).slice(0, 8);
  await Promise.all(photos.map((p) => get(`/photos/${p}`, cookie, samples)));
  for (const id of unique(discover, /href="\/people\/([^"?]+)"/g).slice(0, 2)) {
    await get(`/people/${id}`, cookie, samples);
  }
  await get("/likes", cookie, samples);
  const chats = await get("/chats", cookie, samples);
  const chat = unique(chats, /href="\/chat\/([^"/?]+)"/g)[0];
  if (chat) await get(`/chat/${chat}`, cookie, samples);
}

const pct = (sorted: number[], p: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;

const results: Record<string, unknown>[] = [];
let next = 0;
for (const concurrency of levels) {
  const samples: Sample[] = [];
  const until = Date.now() + seconds * 1000;
  const started = performance.now();
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (Date.now() < until) await browse(cookies[next++ % cookies.length], samples);
    }),
  );
  const elapsed = (performance.now() - started) / 1000;
  console.log(`\n${concurrency} people browsing at once for ${seconds}s:`);
  console.log(
    `${(samples.length / elapsed).toFixed(1)} requests/s, ${samples.filter((s) => !s.ok).length} errors`,
  );
  const routes = [...new Set(samples.map((s) => s.route))].sort();
  const rows = routes.map((route) => {
    const mine = samples.filter((s) => s.route === route);
    const ms = mine.map((s) => s.ms).sort((a, b) => a - b);
    return {
      route,
      requests: mine.length,
      errors: mine.filter((s) => !s.ok).length,
      p50: Math.round(pct(ms, 50)),
      p95: Math.round(pct(ms, 95)),
      p99: Math.round(pct(ms, 99)),
      max: Math.round(ms[ms.length - 1]),
    };
  });
  console.table(rows);
  results.push({ concurrency, seconds, requestsPerSecond: samples.length / elapsed, rows });
}
const out = arg("out");
if (out) await writeFile(out, JSON.stringify(results, null, 2));
