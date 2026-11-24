import "server-only";
import { z } from "zod";

/**
 * Server-side environment variables, validated on first use.
 *
 * Validation is lazy (not at import time) so builds and tests that don't touch a feature
 * don't need its credentials. Error messages name the variable but never include its value.
 * Each feature has its own schema, so e.g. the health check doesn't require auth secrets.
 */
const postgresUrl = z
  .string()
  .regex(/^postgres(ql)?:\/\//, "must be a postgres:// or postgresql:// connection string");

const databaseEnvSchema = z.object({
  /** Pooled connection string, used by the running app. Set by the Neon Vercel integration. */
  DATABASE_URL: postgresUrl,
});

const authEnvSchema = z.object({
  /** Signs and encrypts session cookies and stored OAuth tokens. Same value in Production and Preview. */
  BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
  GOOGLE_CLIENT_ID: z.string().min(1, "is required"),
  GOOGLE_CLIENT_SECRET: z.string().min(1, "is required"),
});

export type ServerEnv = z.infer<typeof databaseEnvSchema>;
export type AuthEnv = z.infer<typeof authEnvSchema>;

function parse<T extends z.ZodType>(schema: T, label: string): z.infer<T> {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid ${label} environment: ${problems.join("; ")}`);
  }
  return result.data;
}

let cachedServer: ServerEnv | undefined;
let cachedAuth: AuthEnv | undefined;

export function serverEnv(): ServerEnv {
  return (cachedServer ??= parse(databaseEnvSchema, "server"));
}

export function authEnv(): AuthEnv {
  return (cachedAuth ??= parse(authEnvSchema, "auth"));
}

/** Test helper: forget cached environments so a test can change process.env. */
export function resetServerEnvForTests(): void {
  cachedServer = undefined;
  cachedAuth = undefined;
}
