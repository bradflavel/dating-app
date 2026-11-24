/**
 * Works out which URLs Better Auth should use in each environment (ADR 0017).
 *
 * - Production: the project's production domain, from Vercel's system variable
 *   VERCEL_PROJECT_PRODUCTION_URL. This is the URL registered with Google.
 * - Preview: the deployment's own URL. Google can't be given every preview URL, so the
 *   oAuthProxy plugin sends the Google callback via production and back to the preview.
 * - Local and tests: BETTER_AUTH_URL, or http://localhost:3000.
 *
 * Pure function of the environment, so it can be unit tested.
 */
export type AuthUrls = {
  baseURL: string;
  productionURL: string;
  trustedOrigins: string[];
};

type Env = Record<string, string | undefined>;

const https = (host: string) => `https://${host}`;

export function resolveAuthUrls(env: Env): AuthUrls {
  const production = env.VERCEL_PROJECT_PRODUCTION_URL;

  if (env.VERCEL_ENV === "production") {
    if (!production) throw new Error("VERCEL_PROJECT_PRODUCTION_URL is not set");
    const url = https(production);
    return { baseURL: url, productionURL: url, trustedOrigins: [url] };
  }

  if (env.VERCEL_ENV === "preview") {
    if (!production || !env.VERCEL_URL) {
      throw new Error("VERCEL_URL and VERCEL_PROJECT_PRODUCTION_URL must be set on previews");
    }
    const deployment = https(env.VERCEL_URL);
    const branch = env.VERCEL_BRANCH_URL ? https(env.VERCEL_BRANCH_URL) : undefined;
    return {
      baseURL: deployment,
      productionURL: https(production),
      // The same preview is reachable at its deployment URL and its branch URL.
      trustedOrigins: branch ? [deployment, branch] : [deployment],
    };
  }

  const local = env.BETTER_AUTH_URL ?? "http://localhost:3000";
  return { baseURL: local, productionURL: local, trustedOrigins: [local] };
}
