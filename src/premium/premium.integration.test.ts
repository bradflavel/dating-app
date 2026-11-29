// @vitest-environment node
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import Stripe from "stripe";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as webhook } from "@/app/api/stripe/webhook/route";
import { getDb, resetDbForTests } from "@/db/client";
import { photos, premiumSubscriptions, profiles, stripeEvents, users } from "@/db/schema";
import type { Viewer } from "@/discovery/data";
import { resetServerEnvForTests } from "@/env";
import { likeAllowance, LikeLimitError, likePerson, likesYou, passPerson } from "@/likes/data";
import type { Gender } from "@/profile/options";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import { getSubscription, hasPremium } from "./data";
import { setBillingApiForTests } from "./stripe";
import {
  freshenSubscription,
  handleStripeEvent,
  refreshLapsed,
  refreshPremium,
  replaces,
  syncCheckout,
} from "./sync";

const adminUrl = process.env.TEST_DATABASE_URL;
const SECRET = "whsec_test_secret_for_tests_only";

describe.skipIf(!adminUrl)("Premium (real Postgres, fake Stripe)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;
  /** What "Stripe" currently says about each subscription and checkout session. */
  let subscriptions: Map<string, Stripe.Subscription>;
  let sessions: Map<string, Stripe.Checkout.Session>;
  let fetched: string[];

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
  }, 60_000);

  beforeEach(() => {
    subscriptions = new Map();
    sessions = new Map();
    fetched = [];
    setBillingApiForTests({
      subscription: async (id) => {
        fetched.push(id);
        const sub = subscriptions.get(id);
        if (!sub) throw new Error(`No such subscription: ${id}`);
        return sub;
      },
      checkoutSession: async (id) => {
        const session = sessions.get(id);
        if (!session) throw new Error(`No such session: ${id}`);
        return session;
      },
      createCheckout: async () => ({ url: "https://checkout.stripe.com/test" }),
      createPortal: async () => ({ url: "https://billing.stripe.com/test" }),
      price: async () => ({ unit_amount: 999, currency: "aud" }) as Stripe.Price,
      cancelSubscription: async () => ({}),
      deleteCustomer: async () => ({}),
    });
  });

  afterEach(async () => {
    setBillingApiForTests(undefined);
    delete process.env.STRIPE_WEBHOOK_SECRET;
    await getDb().delete(stripeEvents);
    await getDb().delete(users);
  });

  afterAll(async () => {
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  async function person(gender: Gender, name = "P"): Promise<Viewer> {
    const id = randomUUID();
    const email = `${id}@example.com`;
    await getDb().insert(users).values({ id, name, email });
    await getDb()
      .insert(profiles)
      .values({
        userId: id,
        firstName: name,
        birthdate: "1994-01-01",
        gender,
        interestedIn: [gender === "man" ? "woman" : "man"],
        location: sql`ST_SetSRID(ST_MakePoint(170.5, -45.87), 4326)`,
        onboardingCompletedAt: sql`now()`,
      });
    await getDb().insert(photos).values({ userId: id, position: 0, width: 900, height: 1200 });
    return { id, email };
  }

  const now = () => Math.floor(Date.now() / 1000);

  /** Sets what Stripe says about a subscription, and returns it. */
  function stripeSays(
    id: string,
    userId: string,
    status: Stripe.Subscription.Status,
    {
      environment = "local",
      created = now() - 60,
      periodEnd = now() + 30 * 86400,
      cancelAt = null as number | null,
      cancelAtPeriodEnd = false,
    } = {},
  ) {
    const sub = {
      id,
      object: "subscription",
      customer: `cus_${userId.slice(0, 8)}`,
      status,
      created,
      cancel_at: cancelAt,
      cancel_at_period_end: cancelAtPeriodEnd,
      metadata: { userId, environment },
      items: { data: [{ current_period_end: periodEnd }] },
    } as unknown as Stripe.Subscription;
    subscriptions.set(id, sub);
    return sub;
  }

  let eventCount = 0;
  function event(type: string, object: unknown): Stripe.Event {
    eventCount += 1;
    return { id: `evt_${eventCount}`, type, data: { object } } as unknown as Stripe.Event;
  }

  it("grants Premium from a verified webhook, using Stripe's current record", async () => {
    const alex = await person("man");
    const sub = stripeSays("sub_1", alex.id, "active");
    expect(await handleStripeEvent(event("customer.subscription.created", sub))).toBe("handled");
    expect(await hasPremium(alex.id)).toBe(true);
    expect(fetched).toEqual(["sub_1"]);

    // Cancelled in Stripe: the next event, whatever it carries, ends Premium.
    stripeSays("sub_1", alex.id, "canceled");
    await handleStripeEvent(event("customer.subscription.deleted", sub));
    expect(await hasPremium(alex.id)).toBe(false);
  });

  it("handles each event once, and doesn't care what order events arrive in", async () => {
    const alex = await person("man");
    const stale = stripeSays("sub_1", alex.id, "incomplete");
    const created = event("customer.subscription.created", stale);
    stripeSays("sub_1", alex.id, "active");
    const updated = event("customer.subscription.updated", subscriptions.get("sub_1"));

    // The update is delivered first, then the older "created" event, then a redelivery.
    await handleStripeEvent(updated);
    expect(await handleStripeEvent(created)).toBe("handled");
    expect(await handleStripeEvent(updated)).toBe("duplicate");
    // Each sync read Stripe's current state, so the stale payload never won.
    expect(await hasPremium(alex.id)).toBe(true);
  });

  it("ignores subscriptions from another environment or for someone else", async () => {
    const alex = await person("man");
    const sam = await person("man");
    // A preview checkout shares Stripe with production, but production ignores it.
    const preview = stripeSays("sub_p", alex.id, "active", { environment: "preview" });
    expect(await handleStripeEvent(event("customer.subscription.created", preview))).toBe(
      "ignored",
    );
    expect(await hasPremium(alex.id)).toBe(false);

    // A Checkout session can only be confirmed by the person who started it.
    stripeSays("sub_a", alex.id, "active");
    sessions.set("cs_test_a", {
      id: "cs_test_a",
      mode: "subscription",
      client_reference_id: alex.id,
      metadata: { userId: alex.id, environment: "local" },
      subscription: "sub_a",
    } as unknown as Stripe.Checkout.Session);
    expect(await syncCheckout(sam.id, "cs_test_a")).toBe(false);
    expect(await hasPremium(sam.id)).toBe(false);
    expect(await syncCheckout(alex.id, "cs_test_a")).toBe(true);
    expect(await hasPremium(alex.id)).toBe(true);
  });

  it("never lets an old ended subscription replace a current one", async () => {
    const alex = await person("man");
    await handleStripeEvent(
      event("customer.subscription.created", stripeSays("sub_new", alex.id, "active")),
    );
    const old = stripeSays("sub_old", alex.id, "canceled", { created: now() - 400 * 86400 });
    await handleStripeEvent(event("customer.subscription.deleted", old));
    expect(await hasPremium(alex.id)).toBe(true);

    const row = (s: string, created: number) => ({
      userId: "u",
      stripeCustomerId: "c",
      stripeSubscriptionId: s,
      status: "canceled",
      currentPeriodEnd: new Date(),
      cancelAtPeriodEnd: false,
      stripeCreatedAt: new Date(created),
    });
    // Neither gives Premium: the newer one is kept.
    expect(replaces(row("a", 2), row("b", 1))).toBe(false);
    expect(replaces(row("a", 1), row("b", 2))).toBe(true);
  });

  it("re-reads subscriptions whose paid period has passed", async () => {
    const alex = await person("man");
    await handleStripeEvent(
      event(
        "customer.subscription.created",
        stripeSays("sub_1", alex.id, "active", { periodEnd: now() - 3600 }),
      ),
    );
    // The cancellation webhook never arrived; the daily job catches it.
    stripeSays("sub_1", alex.id, "canceled");
    expect(await hasPremium(alex.id)).toBe(true);
    expect(await refreshLapsed()).toBe(1);
    expect(await hasPremium(alex.id)).toBe(false);
  });

  it("only accepts webhooks signed by Stripe", async () => {
    const alex = await person("man");
    const sub = stripeSays("sub_1", alex.id, "active");
    const body = JSON.stringify(event("customer.subscription.created", sub));
    const post = (signature: string | null) =>
      webhook(
        new Request("http://localhost/api/stripe/webhook", {
          method: "POST",
          body,
          headers: signature ? { "stripe-signature": signature } : {},
        }),
      );

    expect((await post("t=1,v1=abc")).status).toBe(503);
    process.env.STRIPE_WEBHOOK_SECRET = SECRET;
    expect((await post(null)).status).toBe(400);
    const forged = Stripe.webhooks.generateTestHeaderString({
      payload: body,
      secret: "whsec_someone_elses_secret",
    });
    expect((await post(forged)).status).toBe(400);
    expect(await hasPremium(alex.id)).toBe(false);

    const signed = Stripe.webhooks.generateTestHeaderString({ payload: body, secret: SECRET });
    const response = await post(signed);
    expect(response.status).toBe(200);
    expect(await hasPremium(alex.id)).toBe(true);
  });

  it("gives Premium unlimited likes, but keeps the daily limit for everyone else", async () => {
    const alex = await person("man");
    const sam = await person("man");
    const women = await Promise.all([person("woman"), person("woman"), person("woman")]);
    await handleStripeEvent(
      event("customer.subscription.created", stripeSays("sub_1", alex.id, "active")),
    );

    for (const w of women) await likePerson(alex, w.id, 1);
    expect((await likeAllowance(alex.id, 1)).remaining).toBeNull();

    await likePerson(sam, women[0].id, 1);
    await expect(likePerson(sam, women[1].id, 1)).rejects.toBeInstanceOf(LikeLimitError);
    expect((await likeAllowance(sam.id, 1)).remaining).toBe(0);
  });

  it("shows everyone how many people like them, but only Premium who", async () => {
    const maya = await person("woman", "Maya");
    const [alex, ben, sam] = await Promise.all([
      person("man", "Alex"),
      person("man", "Ben"),
      person("man", "Sam"),
    ]);
    await likePerson(alex, maya.id);
    await likePerson(ben, maya.id);
    await likePerson(sam, maya.id);
    // Answered already: a pass, and a like back (a match), so they're not waiting.
    await passPerson(maya, ben.id);
    await likePerson(maya, sam.id);

    expect(await likesYou(maya)).toEqual({ premium: false, total: 1 });
    await handleStripeEvent(
      event("customer.subscription.created", stripeSays("sub_m", maya.id, "active")),
    );
    const result = await likesYou(maya);
    expect(result.premium && result.people.map((p) => p.firstName)).toEqual(["Alex"]);
  });

  it("shows a cancellation however Stripe marks it, and Premium lasts until the end", async () => {
    const alex = await person("man");
    const periodEnd = now() + 30 * 86400;
    await handleStripeEvent(
      event("customer.subscription.created", stripeSays("sub_1", alex.id, "active", { periodEnd })),
    );
    expect((await getSubscription(alex.id))?.endsAtPeriodEnd).toBe(false);

    // Newer accounts: the portal sets a cancel date rather than the old flag.
    stripeSays("sub_1", alex.id, "active", { periodEnd, cancelAt: periodEnd });
    await refreshPremium(alex.id);
    const viaDate = await getSubscription(alex.id);
    expect(viaDate?.endsAtPeriodEnd).toBe(true);
    expect(viaDate?.renewsOrEndsAt.getTime()).toBe(periodEnd * 1000);
    expect(await hasPremium(alex.id)).toBe(true);

    stripeSays("sub_1", alex.id, "active", { periodEnd, cancelAtPeriodEnd: true });
    await refreshPremium(alex.id);
    expect((await getSubscription(alex.id))?.endsAtPeriodEnd).toBe(true);
  });

  it("re-reads a stored subscription on the Premium page once it's a minute old", async () => {
    const alex = await person("man");
    await handleStripeEvent(
      event("customer.subscription.created", stripeSays("sub_1", alex.id, "active")),
    );
    // Cancelled in Stripe's portal, then back to the app without the return link.
    stripeSays("sub_1", alex.id, "active", { cancelAtPeriodEnd: true });
    fetched = [];
    await freshenSubscription(alex.id);
    expect(fetched).toEqual([]);

    await getDb()
      .update(premiumSubscriptions)
      .set({ syncedAt: sql`now() - interval '2 minutes'` });
    await freshenSubscription(alex.id);
    expect(fetched).toEqual(["sub_1"]);
    expect((await getSubscription(alex.id))?.endsAtPeriodEnd).toBe(true);
  });

  it("keeps the free count steady when filters change, and shows Premium everyone", async () => {
    const maya = await person("woman", "Maya");
    const alex = await person("man", "Alex");
    const ben = await person("man", "Ben");
    await likePerson(alex, maya.id);
    await likePerson(ben, maya.id);
    expect(await likesYou(maya)).toEqual({ premium: false, total: 2 });
    // Narrowing her filters so nobody fits doesn't change the count.
    await getDb()
      .update(profiles)
      .set({ ageMin: 60, ageMax: 61 })
      .where(sql`${profiles.userId} = ${maya.id}`);
    expect(await likesYou(maya)).toEqual({ premium: false, total: 2 });

    await handleStripeEvent(
      event("customer.subscription.created", stripeSays("sub_m", maya.id, "active")),
    );
    // With Premium she sees both, though neither fits her filters any more (ADR 0036).
    const result = await likesYou(maya);
    expect(result).toMatchObject({ premium: true, total: 2 });
    expect(result.premium && result.people.map((p) => p.firstName).sort()).toEqual(["Alex", "Ben"]);
  });

  it("stores nothing for a deleted account", async () => {
    const alex = await person("man");
    const sub = stripeSays("sub_1", alex.id, "active");
    await getDb().delete(users);
    expect(await handleStripeEvent(event("customer.subscription.created", sub))).toBe("handled");
    expect(await getDb().select().from(premiumSubscriptions)).toEqual([]);
  });
});
