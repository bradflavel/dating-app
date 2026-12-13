// @vitest-environment node
import { serializeSignedCookie } from "better-call";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST } from "@/app/api/auth/[...all]/route";
import { getDb, resetDbForTests } from "@/db/client";
import { resetServerEnvForTests } from "@/env";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import { getAuth, resetAuthForTests } from "./server";

const adminUrl = process.env.TEST_DATABASE_URL;
const BASE = "http://localhost:3000";
const SECRET = "test-secret-that-is-at-least-32-characters-long";
const ENV_KEYS = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "SIGNUP_ALLOWED_EMAILS",
] as const;

/**
 * Exercises the real Better Auth configuration (src/auth/server.ts) through the real
 * route handler, against a freshly migrated Postgres database. Google itself is never
 * contacted: these tests stop at the redirect to Google's consent screen.
 */
describe.skipIf(!adminUrl)("auth (real Postgres)", () => {
  let database: TestDatabase;
  const saved: Partial<Record<(typeof ENV_KEYS)[number], string>> = {};

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    Object.assign(process.env, {
      DATABASE_URL: database.url,
      BETTER_AUTH_SECRET: SECRET,
      BETTER_AUTH_URL: BASE,
      GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "test-google-secret",
      SIGNUP_ALLOWED_EMAILS: "",
    });
    resetServerEnvForTests();
    resetAuthForTests();
    await resetDbForTests();
  }, 60_000);

  afterAll(async () => {
    await resetDbForTests();
    resetAuthForTests();
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    resetServerEnvForTests();
    await database?.drop();
  });

  const startGoogleSignIn = (
    ip: string,
    { origin = BASE, callbackURL = "/home", cookie }: Record<string, string | undefined> = {},
  ) =>
    POST(
      new Request(`${BASE}/api/auth/sign-in/social`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin,
          "x-forwarded-for": ip,
          ...(cookie ? { cookie } : {}),
        },
        body: JSON.stringify({ provider: "google", callbackURL }),
      }),
    );

  it("sends people to Google's consent screen with a safe OAuth request", async () => {
    const res = await startGoogleSignIn("203.0.113.1");
    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    const google = new URL(url);

    expect(google.hostname).toBe("accounts.google.com");
    expect(google.searchParams.get("client_id")).toBe("test-client.apps.googleusercontent.com");
    expect(google.searchParams.get("redirect_uri")).toBe(`${BASE}/api/auth/callback/google`);
    expect(google.searchParams.get("response_type")).toBe("code");
    expect(google.searchParams.get("scope")?.split(" ")).toEqual(
      expect.arrayContaining(["openid", "email", "profile"]),
    );
    expect(google.searchParams.get("prompt")).toBe("select_account");
    // CSRF protection (state) and PKCE (code challenge) are both present.
    expect(google.searchParams.get("state")).toBeTruthy();
    expect(google.searchParams.get("code_challenge")).toBeTruthy();
    expect(google.searchParams.get("code_challenge_method")).toBe("S256");
  });

  it("rejects cross-site requests that carry the visitor's cookies (CSRF)", async () => {
    const res = await startGoogleSignIn("203.0.113.2", {
      origin: "https://evil.example",
      cookie: "better-auth.session_token=anything",
    });
    expect(res.status).toBe(403);
  });

  it("refuses to send people to another website after sign-in (open redirect)", async () => {
    const res = await startGoogleSignIn("203.0.113.5", {
      callbackURL: "https://evil.example/steal",
    });
    expect(res.status).toBe(403);
  });

  it("rate-limits repeated sign-in attempts from one IP (10 per minute)", async () => {
    const ip = "203.0.113.3";
    for (let i = 0; i < 10; i++) {
      expect((await startGoogleSignIn(ip)).status).toBe(200);
    }
    const blocked = await startGoogleSignIn(ip);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("x-retry-after"))).toBeGreaterThan(0);
    // Other people aren't affected by one IP's limit.
    expect((await startGoogleSignIn("203.0.113.4")).status).toBe(200);
  });

  // Better Auth runs the user.create hook for every new account, whichever way it's made.
  const createUser = async (email: string) =>
    (await getAuth().$context).internalAdapter.createUser(
      { name: "Alex Example", email, emailVerified: true },
      { method: "admin" }, // provisioned directly by the test, not via a sign-in flow
    );
  const userCount = async (email: string) => {
    const { rows } = await getDb().execute(
      sql`select count(*)::int as n from users where email = ${email}`,
    );
    return rows[0];
  };

  describe("closed sign-ups (ADR 0041)", () => {
    it("refuses new accounts when nobody is allowlisted", async () => {
      process.env.SIGNUP_ALLOWED_EMAILS = "";
      const email = `new-${crypto.randomUUID()}@example.com`;
      await expect(createUser(email)).rejects.toMatchObject({
        body: { code: "SIGNUPS_CLOSED" },
      });
      expect(await userCount(email)).toEqual({ n: 0 });
    });

    it("refuses emails that aren't on the list", async () => {
      process.env.SIGNUP_ALLOWED_EMAILS = "friend@example.com";
      const email = "stranger@example.com";
      await expect(createUser(email)).rejects.toMatchObject({
        body: { code: "SIGNUPS_CLOSED" },
      });
      expect(await userCount(email)).toEqual({ n: 0 });
    });

    it("lets listed emails create an account, ignoring case", async () => {
      process.env.SIGNUP_ALLOWED_EMAILS = "someone@example.com, Friend@Example.com";
      const user = await createUser("friend@example.com");
      expect(user.email).toBe("friend@example.com");
    });

    it("keeps letting existing accounts sign in after they're taken off the list", async () => {
      const email = `existing-${crypto.randomUUID()}@example.com`;
      process.env.SIGNUP_ALLOWED_EMAILS = email;
      const user = await createUser(email);
      process.env.SIGNUP_ALLOWED_EMAILS = "";
      const ctx = await getAuth().$context;
      const session = await ctx.internalAdapter.createSession(user.id);
      expect(session.userId).toBe(user.id);
    });
  });

  describe("sessions", () => {
    async function signedInCookie() {
      const email = `alex-${crypto.randomUUID()}@example.com`;
      process.env.SIGNUP_ALLOWED_EMAILS = email;
      const user = await createUser(email);
      const ctx = await getAuth().$context;
      const session = await ctx.internalAdapter.createSession(user.id);
      const cookie = await serializeSignedCookie(
        ctx.authCookies.sessionToken.name,
        session.token,
        SECRET,
      );
      return { user, cookie: cookie.split(";")[0] };
    }

    const getSession = (cookie: string) =>
      getAuth().api.getSession({ headers: new Headers({ cookie }) });

    it("recognises a valid session cookie", async () => {
      const { user, cookie } = await signedInCookie();
      const session = await getSession(cookie);
      expect(session?.user.id).toBe(user.id);
      expect(session?.user.email).toBe(user.email);
    });

    it("rejects a tampered session cookie", async () => {
      const { cookie } = await signedInCookie();
      const [name, value] = cookie.split("=");
      const tampered = `${name}=${value.slice(0, -4)}AAAA`;
      expect(await getSession(tampered)).toBeNull();
    });

    it("deleting a user removes their sessions and signs them out", async () => {
      const { user, cookie } = await signedInCookie();
      const ctx = await getAuth().$context;
      await ctx.internalAdapter.deleteUser(user.id);

      expect(await getSession(cookie)).toBeNull();
      const { rows } = await getDb().execute(
        sql`select count(*)::int as n from sessions where user_id = ${user.id}`,
      );
      expect(rows[0]).toEqual({ n: 0 });
    });
  });
});
