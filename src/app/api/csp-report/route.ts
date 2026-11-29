import { parseReports, recordViolations } from "@/ops/csp-reports";

/**
 * Where browsers send Content Security Policy violation reports (ADR 0034). Public by
 * necessity (browsers post without signing in), so it only ever stores counts of a
 * directive, a blocked origin and a page path, and caps how much it reads.
 */
const MAX_BODY = 64 * 1024;

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BODY) return new Response(null, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  await recordViolations(parseReports(body));
  return new Response(null, { status: 204 });
}
