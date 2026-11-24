import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { oAuthProxy } from "better-auth/plugins/oauth-proxy";
import { APP_NAME } from "@/config/app";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { authEnv } from "@/env";
import { resolveAuthUrls } from "./urls";

/**
 * Better Auth, self-hosted in this app (ADR 0006, ADR 0017).
 *
 * Created lazily so builds and tests that don't touch auth need no secrets.
 */
function createAuth() {
  const env = authEnv();
  const urls = resolveAuthUrls(process.env);

  return betterAuth({
    appName: APP_NAME,
    baseURL: urls.baseURL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: urls.trustedOrigins,
    database: drizzleAdapter(getDb(), { provider: "pg", schema, usePlural: true }),

    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        // Always show Google's account chooser, so shared devices don't sign in silently.
        prompt: "select_account",
      },
    },

    // Google tokens aren't used after sign-in, but Better Auth stores them. Encrypt at rest.
    account: { encryptOAuthTokens: true },

    // Serverless instances don't share memory, so counters live in Postgres.
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/social": { window: 60, max: 10 },
      },
    },

    advanced: {
      // Better Auth silently disables origin and redirect-URL checks when it detects a
      // test run. Setting this explicitly keeps the production behaviour everywhere, so
      // the security tests exercise the real protections instead of passing vacuously.
      disableOriginCheck: false,
      // Vercel sets x-vercel-forwarded-for itself, so clients can't spoof the IP used for
      // rate limiting. x-forwarded-for is the fallback outside Vercel.
      ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for", "x-forwarded-for"] },
    },

    plugins: [
      // Lets preview deployments use Google sign-in through the production callback URL.
      oAuthProxy({ productionURL: urls.productionURL }),
      // Must be last: lets Server Actions set auth cookies.
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

let instance: Auth | undefined;

export function getAuth(): Auth {
  return (instance ??= createAuth());
}

/** Test helper: forget the instance so the next getAuth() re-reads the environment. */
export function resetAuthForTests(): void {
  instance = undefined;
}
