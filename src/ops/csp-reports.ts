import "server-only";
import { desc, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { cspReports } from "@/db/schema";

/**
 * Collecting Content Security Policy violation reports (ADR 0034). Browsers send them in
 * two formats; both are reduced to (directive, blocked origin or keyword, page path) and
 * counted. Anyone can post a report, so the input is treated as untrusted: values are
 * shortened and normalised, and the table stops taking new kinds of report at a cap.
 */

export const MAX_REPORT_KINDS = 500;
export const CSP_REPORTS_KEPT_DAYS = 30;

export type Violation = { directive: string; blocked: string; page: string };

const KEYWORDS = new Set([
  "inline",
  "eval",
  "wasm-eval",
  "data",
  "blob",
  "self",
  "trusted-types-policy",
  "trusted-types-sink",
]);

function originOf(value: string): string {
  if (KEYWORDS.has(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === "data:" || url.protocol === "blob:"
      ? url.protocol.slice(0, -1)
      : url.origin;
  } catch {
    return "other";
  }
}

/** A page path with ids (uuids, long tokens) replaced, so it can't identify anyone. */
function pathOf(value: string): string {
  try {
    const path = new URL(value).pathname
      .split("/")
      .map((part) => (/^[0-9a-f-]{16,}$/i.test(part) || part.length > 32 ? ":id" : part))
      .join("/");
    return path.slice(0, 120) || "/";
  } catch {
    return "other";
  }
}

function directiveOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  return /^[a-z-]{3,40}$/.test(name) ? name : null;
}

type Raw = Record<string, unknown>;

/** Reads both report formats: report-uri's `{ "csp-report": {...} }` and Reporting API arrays. */
export function parseReports(body: unknown): Violation[] {
  const items: Raw[] = Array.isArray(body)
    ? body
        .filter(
          (r): r is Raw =>
            typeof r === "object" && r !== null && (r as Raw).type === "csp-violation",
        )
        .map((r) => ((r as Raw).body ?? {}) as Raw)
    : typeof body === "object" && body !== null && "csp-report" in body
      ? [((body as Raw)["csp-report"] ?? {}) as Raw]
      : [];
  return items.slice(0, 20).flatMap((r) => {
    const directive = directiveOf(
      r.effectiveDirective ?? r["effective-directive"] ?? r["violated-directive"],
    );
    const blocked = r.blockedURL ?? r["blocked-uri"];
    const page = r.documentURL ?? r["document-uri"];
    if (!directive || typeof blocked !== "string" || typeof page !== "string") return [];
    return [
      { directive, blocked: originOf(blocked.slice(0, 500)), page: pathOf(page.slice(0, 500)) },
    ];
  });
}

export async function recordViolations(violations: Violation[]): Promise<void> {
  if (violations.length === 0) return;
  const [{ kinds }] = await getDb()
    .select({ kinds: sql<number>`count(*)::int` })
    .from(cspReports);
  for (const v of violations) {
    if (kinds >= MAX_REPORT_KINDS) {
      // Full: only count kinds already seen.
      await getDb()
        .update(cspReports)
        .set({ count: sql`${cspReports.count} + 1`, lastSeen: sql`now()` })
        .where(
          sql`${cspReports.directive} = ${v.directive} and ${cspReports.blocked} = ${v.blocked} and ${cspReports.page} = ${v.page}`,
        );
      continue;
    }
    await getDb()
      .insert(cspReports)
      .values(v)
      .onConflictDoUpdate({
        target: [cspReports.directive, cspReports.blocked, cspReports.page],
        set: { count: sql`${cspReports.count} + 1`, lastSeen: sql`now()` },
      });
  }
}

/** The most frequent recent violations, for the moderation page. */
export async function recentViolations(limit = 20) {
  return getDb()
    .select()
    .from(cspReports)
    .where(sql`${cspReports.lastSeen} > now() - make_interval(days => ${CSP_REPORTS_KEPT_DAYS})`)
    .orderBy(desc(cspReports.count))
    .limit(limit);
}

export async function forgetOldViolations(): Promise<number> {
  const deleted = await getDb()
    .delete(cspReports)
    .where(sql`${cspReports.lastSeen} < now() - make_interval(days => ${CSP_REPORTS_KEPT_DAYS})`)
    .returning({ id: cspReports.id });
  return deleted.length;
}
