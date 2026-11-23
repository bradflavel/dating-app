import "server-only";
import { z } from "zod";

/**
 * Server-side environment variables, validated on first use.
 *
 * Validation is lazy (not at import time) so builds and tests that don't touch the
 * database don't need real credentials. Error messages name the variable but never
 * include its value.
 */
const postgresUrl = z
  .string()
  .regex(/^postgres(ql)?:\/\//, "must be a postgres:// or postgresql:// connection string");

const serverEnvSchema = z.object({
  /** Pooled connection string, used by the running app. Set by the Neon Vercel integration. */
  DATABASE_URL: postgresUrl,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const result = serverEnvSchema.safeParse(process.env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid server environment: ${problems.join("; ")}`);
  }
  cached = result.data;
  return cached;
}

/** Test helper: forget the cached environment so a test can change process.env. */
export function resetServerEnvForTests(): void {
  cached = undefined;
}
