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

/**
 * Payments (ADR 0028). Only Stripe test-mode keys are accepted, so this portfolio app can
 * never take a real payment even if a live key were pasted in by mistake.
 */
const billingEnvSchema = z.object({
  STRIPE_SECRET_KEY: z
    .string()
    .regex(/^(sk|rk)_test_/, "must be a Stripe test-mode key (sk_test_ or rk_test_)"),
  /** The one Premium price everyone pays (ADR 0013). Not a secret. */
  STRIPE_PRICE_ID: z.string().regex(/^price_/, "must be a Stripe price id (price_...)"),
});

const webhookEnvSchema = z.object({
  /** Signs the events Stripe sends to /api/stripe/webhook. Production only. */
  STRIPE_WEBHOOK_SECRET: z.string().regex(/^whsec_/, "must be a webhook signing secret"),
});

export type ServerEnv = z.infer<typeof databaseEnvSchema>;
export type AuthEnv = z.infer<typeof authEnvSchema>;
export type BillingEnv = z.infer<typeof billingEnvSchema>;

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
let cachedBilling: BillingEnv | undefined;

export function serverEnv(): ServerEnv {
  return (cachedServer ??= parse(databaseEnvSchema, "server"));
}

export function authEnv(): AuthEnv {
  return (cachedAuth ??= parse(authEnvSchema, "auth"));
}

export function billingEnv(): BillingEnv {
  return (cachedBilling ??= parse(billingEnvSchema, "billing"));
}

/** Whether payments are set up here. Without them, the Premium page says it's unavailable. */
export function billingConfigured(): boolean {
  return billingEnvSchema.safeParse(process.env).success;
}

/**
 * What's wrong with the payment settings, for the logs: variable names and the rule each
 * breaks, never their values.
 */
export function billingProblems(): string[] {
  const result = billingEnvSchema.safeParse(process.env);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
}

/** The webhook signing secret, read fresh each time (it's only needed per request). */
export function webhookSecret(): string {
  return parse(webhookEnvSchema, "webhook").STRIPE_WEBHOOK_SECRET;
}

/** Test helper: forget cached environments so a test can change process.env. */
export function resetServerEnvForTests(): void {
  cachedServer = undefined;
  cachedAuth = undefined;
  cachedBilling = undefined;
}
