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

const PARAMS = /\nparams: [\s\S]*/;
const stripParams = (text: string) => text.replace(PARAMS, "\nparams: [redacted]");

/**
 * Libraries wrap database errors in their own (Better Auth's "Failed to get session"
 * wraps the query that looked up the session token), and logging an error prints its
 * whole chain of causes. So the chain is checked too, a few levels deep.
 */
export function redact(value: unknown, depth = 0): unknown {
  if (isQueryError(value)) {
    const detail = describeCause(value.cause);
    return new Error(`Database query failed${detail ? ` (${detail})` : ""}`);
  }
  if (value instanceof Error) {
    const message = stripParams(value.message);
    const cause =
      depth < 5 && value.cause !== undefined ? redact(value.cause, depth + 1) : value.cause;
    if (message === value.message && cause === value.cause) return value;
    const safe = new Error(message, cause === undefined ? undefined : { cause });
    safe.name = value.name;
    safe.stack = stripParams(value.stack ?? "").replace(value.message, message) || safe.stack;
    return safe;
  }
  if (typeof value === "string" && PARAMS.test(value)) return stripParams(value);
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
