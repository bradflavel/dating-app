// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Structural checks for authorization (docs/security/authorization.md). These read the
 * source rather than run it, so a new server action, route or page that forgets to check
 * who's asking fails here before it can ship. The behaviour of each rule is tested in
 * src/test/authorization.integration.test.ts.
 */

const root = join(__dirname, "..");

function files(dir: string, match: (name: string) => boolean): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path, match);
    return match(entry.name) ? [path] : [];
  });
}

const rel = (path: string) => relative(root, path);

/** The body of every top-level function in a file, by name, and whether it's exported. */
function functions(source: string): Map<string, { exported: boolean; body: string }> {
  const result = new Map<string, { exported: boolean; body: string }>();
  const starts = [...source.matchAll(/^(export )?(?:async )?function (\w+)\(/gm)];
  starts.forEach((match, i) => {
    const end = starts[i + 1]?.index ?? source.length;
    result.set(match[2], { exported: Boolean(match[1]), body: source.slice(match.index, end) });
  });
  return result;
}

/** Every way a server action may establish who's asking. */
const IDENTIFIES = /\b(requireUser|requireModerator|requireTester)\(/;

/**
 * Exported functions that check who's asking, directly or through a helper in the same
 * file that does (e.g. `block` → `run` → `requireUser`).
 */
function identifying(source: string): Map<string, boolean> {
  const all = functions(source);
  const helpers = [...all]
    .filter(([, f]) => !f.exported && IDENTIFIES.test(f.body))
    .map(([n]) => n);
  const viaHelper = helpers.length > 0 ? new RegExp(`\\b(${helpers.join("|")})\\(`) : null;
  return new Map(
    [...all]
      .filter(([, f]) => f.exported && /^export async function/.test(f.body))
      .map(([name, f]) => [name, IDENTIFIES.test(f.body) || Boolean(viaHelper?.test(f.body))]),
  );
}

describe("the checker itself", () => {
  it("catches an action that never checks, and follows helpers that do", () => {
    const source = [
      "async function run() { await requireUser(); }",
      "export async function good() { return run(); }",
      "export async function direct() { await requireModerator(); }",
      "export async function bad() { return 1; }",
    ].join("\n");
    expect(Object.fromEntries(identifying(source))).toEqual({
      good: true,
      direct: true,
      bad: false,
    });
  });
});

describe("server actions", () => {
  const actionFiles = files(root, (n) => n.endsWith(".ts") || n.endsWith(".tsx")).filter((f) =>
    /^["']use server["'];?/.test(readFileSync(f, "utf8").trimStart()),
  );

  it("are all found", () => {
    expect(actionFiles.length).toBeGreaterThanOrEqual(10);
  });

  for (const file of actionFiles) {
    const source = readFileSync(file, "utf8");
    for (const [name, checks] of identifying(source)) {
      it(`${rel(file)}: ${name} checks who's asking first`, () => {
        expect(checks, `${name} must call requireUser/requireModerator/requireTester`).toBe(true);
      });
    }
    it(`${rel(file)} exports only async functions and types`, () => {
      // A "use server" file turns every export into a public endpoint.
      const exported = [...source.matchAll(/^export (?!async function|type |interface )(\w+)/gm)];
      expect(exported.map((m) => m[0])).toEqual([]);
    });
  }
});

/**
 * Every route handler and how it decides who may use it. A new route fails the test
 * until it's added here with its rule, and the rule is checked against its source.
 */
const ROUTES: Record<string, { rule: string; mustContain: RegExp }> = {
  "app/api/auth/[...all]/route.ts": {
    rule: "Better Auth's own sign-in endpoints (origin-checked)",
    mustContain: /toNextJsHandler|getAuth/,
  },
  "app/api/health/route.ts": {
    rule: "Public: returns status only, never data",
    mustContain: /status/,
  },
  "app/api/cron/daily/route.ts": {
    rule: "Bearer CRON_SECRET, compared in constant time",
    mustContain: /CRON_SECRET[\s\S]*timingSafeEqual/,
  },
  "app/api/stripe/webhook/route.ts": {
    rule: "Stripe signature verified before anything else",
    mustContain: /verifiedEvent/,
  },
  "app/api/realtime/token/route.ts": {
    rule: "Session required; token only for the person's own channel",
    mustContain: /getCurrentUser|requireUser/,
  },
  "app/photos/[photoId]/[variant]/route.ts": {
    rule: "Session required, then getPhotoFile, which checks canViewPhotos",
    mustContain: /getCurrentUser[\s\S]*getPhotoFile/,
  },
  "app/api/csp-report/route.ts": {
    rule: "Public (browsers post without signing in); stores only counts, with a size cap",
    mustContain: /MAX_BODY[\s\S]*recordViolations/,
  },
  "app/premium/return/route.ts": {
    rule: "Session required; only re-reads this person's subscription",
    mustContain: /getCurrentUser/,
  },
};

describe("route handlers", () => {
  const routes = files(join(root, "app"), (n) => n === "route.ts").map(rel);

  it("each has a known access rule", () => {
    expect(routes.filter((r) => !(r in ROUTES))).toEqual([]);
    expect(Object.keys(ROUTES).filter((r) => !routes.includes(r))).toEqual([]);
  });

  for (const [route, { rule, mustContain }] of Object.entries(ROUTES)) {
    it(`${route}: ${rule}`, () => {
      expect(readFileSync(join(root, route), "utf8")).toMatch(mustContain);
    });
  }
});

describe("photo access", () => {
  it("getPhotoFile checks canViewPhotos before reading a file", () => {
    const body = functions(readFileSync(join(root, "photos/data.ts"), "utf8")).get("getPhotoFile");
    expect(body?.body).toMatch(/canViewPhotos[\s\S]*photoStorage\(\)\.get/);
  });
});

/** Pages anyone may open without signing in. Everything else must check the session. */
const PUBLIC_PAGES = new Set([
  "app/page.tsx",
  "app/how-matching-works/page.tsx",
  "app/terms/page.tsx",
  "app/privacy/page.tsx",
]);

describe("pages", () => {
  const pages = files(join(root, "app"), (n) => n === "page.tsx").map(rel);

  for (const page of pages) {
    if (PUBLIC_PAGES.has(page)) continue;
    it(`${page} checks who's signed in`, () => {
      expect(readFileSync(join(root, page), "utf8")).toMatch(
        /\b(requireUser|requireModerator|requireTester|getCurrentUser)\(/,
      );
    });
  }
});
