// @vitest-environment node
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db/client";
import { passes, photos, premiumSubscriptions, profiles, users } from "@/db/schema";
import { isVisibleTo, listDiscover, type Viewer } from "@/discovery/data";
import { resetServerEnvForTests } from "@/env";
import {
  lastPassed,
  likePerson,
  NotAvailableError,
  PassedError,
  passPerson,
  PremiumRequiredError,
  undoPass,
} from "@/likes/data";
import type { Gender } from "@/profile/options";
import { blockPerson } from "@/safety/data";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import { setPlaceLookupForTests } from "./places";
import { getTravel, startTravel, stopTravel, TravelError, UNNAMED_PLACE } from "./travel";

const adminUrl = process.env.TEST_DATABASE_URL;
const DUNEDIN = { lng: 170.5028, lat: -45.8788 };
const SYDNEY = { lng: 151.21, lat: -33.87 };

describe.skipIf(!adminUrl)("undo a pass and travel mode (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
  }, 60_000);

  afterEach(async () => {
    await getDb().delete(users);
  });

  afterAll(async () => {
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  async function person(gender: Gender, name: string, at = DUNEDIN): Promise<Viewer> {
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
        location: sql`ST_SetSRID(ST_MakePoint(${at.lng}, ${at.lat}), 4326)`,
        onboardingCompletedAt: sql`now()`,
      });
    await getDb().insert(photos).values({ userId: id, position: 0, width: 900, height: 1200 });
    return { id, email };
  }

  async function givePremium(userId: string, status = "active") {
    await getDb()
      .insert(premiumSubscriptions)
      .values({
        userId,
        stripeCustomerId: `cus_${userId.slice(0, 6)}`,
        stripeSubscriptionId: `sub_${userId}`,
        status,
        currentPeriodEnd: new Date(Date.now() + 30 * 86400_000),
        cancelAtPeriodEnd: false,
        stripeCreatedAt: new Date(),
      })
      .onConflictDoUpdate({ target: premiumSubscriptions.userId, set: { status } });
  }

  it("only Premium can undo a pass, and only on someone still visible", async () => {
    const alex = await person("man", "Alex");
    const maya = await person("woman", "Maya");
    await passPerson(alex, maya.id);
    await expect(likePerson(alex, maya.id)).rejects.toBeInstanceOf(PassedError);
    await expect(undoPass(alex, maya.id)).rejects.toBeInstanceOf(PremiumRequiredError);

    await givePremium(alex.id);
    await undoPass(alex, maya.id);
    expect(await getDb().select().from(passes)).toEqual([]);
    expect(await likePerson(alex, maya.id)).toEqual({ matched: false });

    // Someone who has since blocked you can't be brought back.
    const zoe = await person("woman", "Zoe");
    await passPerson(alex, zoe.id);
    await blockPerson(zoe, alex.id);
    await expect(undoPass(alex, zoe.id)).rejects.toBeInstanceOf(NotAvailableError);
  });

  it("swipe's undo finds the last pass and shows that person first", async () => {
    const alex = await person("man", "Alex");
    const [maya, isla, zoe] = [
      await person("woman", "Maya"),
      await person("woman", "Isla"),
      await person("woman", "Zoe"),
    ];
    await passPerson(alex, maya.id);
    await passPerson(alex, isla.id);
    await getDb()
      .update(passes)
      .set({ createdAt: sql`now() - interval '1 hour'` })
      .where(eq(passes.passedId, maya.id));
    expect(await lastPassed(alex)).toBe(isla.id);

    await givePremium(alex.id);
    await undoPass(alex, isla.id);
    const swipe = await listDiscover(alex, {
      sort: "newest",
      pages: 1,
      undecided: true,
      first: isla.id,
    });
    expect(swipe.people[0].userId).toBe(isla.id);
    expect(swipe.people.map((p) => p.userId)).not.toContain(maya.id);
    expect(swipe.people.map((p) => p.userId)).toContain(zoe.id);
  });

  it("travel mode moves you to another place both ways, marked as visiting", async () => {
    const alex = await person("man", "Alex");
    const sydneySider = await person("woman", "Maya", SYDNEY);
    expect(await isVisibleTo(alex, sydneySider.id)).toBe(false);
    const asked: string[] = [];
    setPlaceLookupForTests(async (path) => {
      asked.push(path);
      return {
        features: [
          { text: "New South Wales", place_name: "NSW", place_type: ["region"], center: [0, 0] },
          { text: "Sydney", place_name: "Sydney, NSW", place_type: ["locality"], center: [0, 0] },
        ],
      };
    });

    await expect(startTravel(alex.id, SYDNEY)).rejects.toBeInstanceOf(TravelError);
    await givePremium(alex.id);
    await expect(startTravel(alex.id, { lat: 120, lng: 0 })).rejects.toBeInstanceOf(TravelError);
    // The pin snaps to the ~5 km grid, and the name comes from looking up the snapped point.
    expect(await startTravel(alex.id, SYDNEY)).toEqual({
      label: "Sydney",
      lat: -33.85,
      lng: 151.2,
    });
    expect(asked).toEqual(["151.2,-33.85"]);
    setPlaceLookupForTests(undefined);

    expect(await isVisibleTo(alex, sydneySider.id)).toBe(true);
    expect(await isVisibleTo(sydneySider, alex.id)).toBe(true);
    const seen = await listDiscover(sydneySider, { sort: "nearest", pages: 1 });
    expect(seen.people.find((p) => p.userId === alex.id)?.visiting).toBe("Sydney");
    // Their own city's people aren't marked.
    const fromAlex = await listDiscover(alex, { sort: "nearest", pages: 1 });
    expect(fromAlex.people.find((p) => p.userId === sydneySider.id)?.visiting).toBeNull();
    expect(await getTravel(alex.id)).toEqual({
      active: true,
      place: { label: "Sydney", lat: -33.85, lng: 151.2 },
    });

    await stopTravel(alex.id);
    expect(await isVisibleTo(alex, sydneySider.id)).toBe(false);
  });

  it("keeps a searched place's name only once it checks out", async () => {
    const alex = await person("man", "Alex");
    await givePremium(alex.id);
    // Reverse lookups (by point) find only a village; searching by name finds the town.
    setPlaceLookupForTests(async (path) => ({
      features: path.includes(",")
        ? [
            {
              text: "Duvauchelle",
              place_name: "Duvauchelle",
              place_type: ["place"],
              center: [172.95, -43.8],
            },
          ]
        : path === "Akaroa"
          ? [
              {
                text: "Akaroa",
                place_name: "Akaroa, New Zealand",
                place_type: ["municipality"],
                center: [172.968, -43.804],
              },
            ]
          : [],
    }));
    const pin = { lat: -43.804, lng: 172.968 };
    expect((await startTravel(alex.id, pin, "Akaroa")).label).toBe("Akaroa");
    expect((await startTravel(alex.id, pin, "Not a real place")).label).toBe("Duvauchelle");
    expect((await startTravel(alex.id, { lat: -33.87, lng: 151.21 }, "Akaroa")).label).toBe(
      "Duvauchelle",
    );
    setPlaceLookupForTests(undefined);
  });

  it("names a point it can't place as a spot on the map", async () => {
    const alex = await person("man", "Alex");
    await givePremium(alex.id);
    setPlaceLookupForTests(async () => ({ features: [] }));
    expect((await startTravel(alex.id, { lat: -40, lng: 160 })).label).toBe(UNNAMED_PLACE);
    setPlaceLookupForTests(async () => {
      throw new Error("down");
    });
    expect((await startTravel(alex.id, { lat: -40, lng: 160 })).label).toBe(UNNAMED_PLACE);
    setPlaceLookupForTests(undefined);
  });

  it("goes home as soon as Premium ends, without anything else running", async () => {
    const alex = await person("man", "Alex");
    const sydneySider = await person("woman", "Maya", SYDNEY);
    await givePremium(alex.id);
    await startTravel(alex.id, SYDNEY);
    expect(await isVisibleTo(sydneySider, alex.id)).toBe(true);

    await givePremium(alex.id, "canceled");
    expect(await isVisibleTo(sydneySider, alex.id)).toBe(false);
    expect(await getTravel(alex.id)).toMatchObject({ active: false, place: { lat: -33.85 } });
    // Stopping never needs Premium.
    await stopTravel(alex.id);
    expect((await getTravel(alex.id)).place).toBeNull();
  });
});
