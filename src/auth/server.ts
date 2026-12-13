import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { oAuthProxy } from "better-auth/plugins/oauth-proxy";
import { APP_NAME } from "@/config/app";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { authEnv } from "@/env";
import { isSuspended } from "@/moderation/data";
import { signupAllowed } from "./signups";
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

    // Suspended accounts can't start a session (ADR 0024). Suspending also deletes their
    // existing sessions, so this is the only check needed. Google sign-in sends them back
    // to the welcome page with ?error=ACCOUNT_SUSPENDED.
    databaseHooks: {
      // Sign-ups are closed (ADR 0041): only allowlisted emails can create an account.
      // Existing accounts never reach this hook, so they keep signing in as normal.
      user: {
        create: {
          async before(user) {
            if (!signupAllowed(user.email)) {
              throw new APIError("FORBIDDEN", {
                code: "SIGNUPS_CLOSED",
                message: "Sign-ups are closed.",
              });
            }
          },
        },
      },
      session: {
        create: {
          async before(session) {
            if (await isSuspended(session.userId)) {
              throw new APIError("FORBIDDEN", {
                code: "ACCOUNT_SUSPENDED",
                message: "This account has been suspended.",
              });
            }
          },
        },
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
