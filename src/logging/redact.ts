/**
 * Keeps personal data out of the server logs (ADR 0031). Drizzle puts every query's
 * values into its error message ("Failed query: ... params: ..."), so a failed save could
 * otherwise log someone's religion, location or message text. Errors like that are
 * replaced with one that names only the database error code and constraint.
 */

type QueryError = Error & { query: string; params: unknown[]; cause?: unknown };

const isQueryError = (value: unknown): value is QueryError =>
  value instanceof Error && "query" in value && "params" in value;

/** The parts of a Postgres error that are safe to log: a code and a constraint name. */
function describeCause(cause: unknown): string {
  if (typeof cause !== "object" || cause === null) return "";
  const c = cause as { code?: unknown; constraint?: unknown };
  return [c.code, c.constraint]
    .filter((part) => typeof part === "string" && part.length > 0)
    .join(" ");
}

export function redact(value: unknown): unknown {
  if (isQueryError(value)) {
    const detail = describeCause(value.cause);
    return new Error(`Database query failed${detail ? ` (${detail})` : ""}`);
  }
  if (value instanceof Error && /\nparams: /.test(value.message)) {
    return new Error(value.message.replace(/\nparams: [\s\S]*/, "\nparams: [redacted]"));
  }
  if (typeof value === "string" && /\nparams: /.test(value)) {
    return value.replace(/\nparams: [\s\S]*/, "\nparams: [redacted]");
  }
  return value;
}

let installed = false;

/** Wraps console.error and console.warn so everything logged goes through redact(). */
export function installLogRedaction(): void {
  if (installed) return;
  installed = true;
  for (const level of ["error", "warn"] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => original(...args.map(redact));
  }
}
