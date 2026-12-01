// @vitest-environment node
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openConversation, sendMessage } from "@/chat/data";
import { getDb, resetDbForTests } from "@/db/client";
import {
  blocks,
  likes,
  matches,
  messages,
  photos,
  premiumSubscriptions,
  profiles,
  reports,
  suspensions,
  users,
} from "@/db/schema";
import {
  canDecideOn,
  canSeeProfile,
  getFilters,
  getVisibleProfile,
  isVisibleTo,
  OutsidePreferencesError,
  saveFilters,
  savePreferences,
  type Viewer,
} from "@/discovery/data";
import { isDemoTester } from "@/discovery/testers";
import { resetServerEnvForTests } from "@/env";
import {
  LikeLimitError,
  likePerson,
  likesYou,
  NotAvailableError,
  passPerson,
  PremiumRequiredError,
  undoPass,
} from "@/likes/data";
import { isModerator } from "@/moderation/moderators";
import { canViewPhotos } from "@/photos/access";
import { SearchError, saveCurrentSearch } from "@/premium/searches";
import { startTravel, TravelError } from "@/premium/travel";
import type { Gender } from "@/profile/options";
import { canActOn } from "@/safety/data";
import { createTestDatabase, type TestDatabase } from "./database";

/**
 * The authorization rules (docs/security/authorization.md), each checked against every
 * kind of person in one place. Alex is the viewer; everyone else is someone Alex might
 * try to see or reach. A rule that changes, or a new kind of person, shows up here as a
 * changed row, so nothing drifts silently.
 */

const adminUrl = process.env.TEST_DATABASE_URL;
const HOME = { lng: 170.5, lat: -45.87 };
const FAR = { lng: 151.21, lat: -33.87 };

describe.skipIf(!adminUrl)("authorization rules (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;
  const savedTesters = process.env.DEMO_TESTER_EMAILS;
  const savedModerators = process.env.MODERATOR_EMAILS;
  const people: Record<string, Viewer> = {};

  async function person(
    key: string,
    gender: Gender,
    {
      at = HOME,
      demo = false,
      finished = true,
      email,
    }: { at?: typeof HOME; demo?: boolean; finished?: boolean; email?: string } = {},
  ) {
    const id = `${key}-${randomUUID()}`;
    const mail = email ?? `${id}@example.com`;
    await getDb().insert(users).values({ id, name: key, email: mail });
    await getDb()
      .insert(profiles)
      .values({
        userId: id,
        firstName: key,
        birthdate: "1994-01-01",
        gender,
        interestedIn: [gender === "man" ? "woman" : "man"],
        location: sql`ST_SetSRID(ST_MakePoint(${at.lng}, ${at.lat}), 4326)`,
        onboardingCompletedAt: finished ? sql`now()` : null,
        isDemo: demo,
      });
    await getDb().insert(photos).values({ userId: id, position: 0, width: 900, height: 1200 });
    people[key] = { id, email: mail };
    return people[key];
  }

  const pair = (a: string, b: string) => (a < b ? { userA: a, userB: b } : { userA: b, userB: a });

  async function matched(a: Viewer, b: Viewer, talk = false) {
    await getDb()
      .insert(likes)
      .values([
        { likerId: a.id, likedId: b.id },
        { likerId: b.id, likedId: a.id },
      ]);
    await getDb().insert(matches).values(pair(a.id, b.id));
    if (talk) {
      await getDb()
        .insert(messages)
        .values({
          ...pair(a.id, b.id),
          senderId: a.id,
          body: "Hello, how has your week been going?",
        });
    }
  }

  async function givePremium(who: Viewer) {
    await getDb()
      .insert(premiumSubscriptions)
      .values({
        userId: who.id,
        stripeCustomerId: "cus_x",
        stripeSubscriptionId: `sub_${who.id}`,
        status: "active",
        currentPeriodEnd: new Date(Date.now() + 30 * 86400_000),
        cancelAtPeriodEnd: false,
        stripeCreatedAt: new Date(),
      });
  }

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    process.env.DEMO_TESTER_EMAILS = "Tess@Example.com";
    process.env.MODERATOR_EMAILS = "mod@example.com";
    resetServerEnvForTests();
    await resetDbForTests();

    const alex = await person("alex", "man");
    await person("visible", "woman");
    await person("outside", "woman", { at: FAR });
    const match = await person("match", "woman");
    await matched(alex, match, true);
    // Matched and talked, then unmatched; she's also outside Alex's filters now.
    const former = await person("former", "woman", { at: FAR });
    await getDb()
      .insert(messages)
      .values({
        ...pair(alex.id, former.id),
        senderId: former.id,
        body: "It was lovely chatting with you!",
      });
    const blockedByAlex = await person("blockedByAlex", "woman");
    await getDb().insert(blocks).values({ blockerId: alex.id, blockedId: blockedByAlex.id });
    const blockedAlex = await person("blockedAlex", "woman");
    await getDb().insert(blocks).values({ blockerId: blockedAlex.id, blockedId: alex.id });
    const suspended = await person("suspended", "woman");
    await matched(alex, suspended, true);
    await getDb().insert(suspensions).values({
      userId: suspended.id,
      email: suspended.email,
      reason: "test",
      createdBy: "mod@example.com",
    });
    await person("demo", "woman", { demo: true });
    await person("unfinished", "woman", { finished: false });
    await person("tess", "man", { email: "tess@example.com" });
  }, 60_000);

  afterAll(async () => {
    await resetDbForTests();
    for (const [key, value] of [
      ["DATABASE_URL", savedUrl],
      ["DEMO_TESTER_EMAILS", savedTesters],
      ["MODERATOR_EMAILS", savedModerators],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    resetServerEnvForTests();
    await database?.drop();
  });

  /**
   * What Alex may do with each person. Columns: see their profile, see their photos,
   * like or pass on them, message them, open the chat, block or report them.
   */
  const RULES = [
    // who               profile photos  like   message chat   block/report
    ["alex (themself)", false, true, false, false, false, false],
    ["visible", true, true, true, false, false, true],
    ["outside", false, false, false, false, false, false],
    ["match", true, true, true, true, true, true],
    ["former", false, false, false, false, false, true],
    ["blockedByAlex", false, false, false, false, false, true],
    ["blockedAlex", false, false, false, false, false, false],
    ["suspended", false, false, false, false, false, true],
    ["demo", false, false, false, false, false, false],
    ["unfinished", false, false, false, false, false, false],
  ] as const;

  const target = (label: string) => people[label.split(" ")[0]];

  describe.each(RULES)("Alex and %s", (label, profile, photosOk, like, message, chat, act) => {
    const alex = () => people.alex;

    it(`can ${profile ? "" : "not "}see the profile`, async () => {
      expect(await canSeeProfile(alex(), target(label).id)).toBe(profile);
    });
    it(`can ${profile || label.startsWith("alex") ? "" : "not "}open the profile page`, async () => {
      // The page also loads your own profile, for "Preview my profile".
      const page = await getVisibleProfile(alex(), target(label).id);
      expect(Boolean(page)).toBe(profile || label.startsWith("alex"));
    });
    it(`can ${photosOk ? "" : "not "}see the photos`, async () => {
      expect(await canViewPhotos(alex(), target(label).id)).toBe(photosOk);
    });
    it(`can ${like ? "" : "not "}like or pass`, async () => {
      expect(await canDecideOn(alex(), target(label).id)).toBe(like);
    });
    it(`can ${message ? "" : "not "}send a message`, async () => {
      const sent = sendMessage(alex(), target(label).id, "Are you around for a walk on Saturday?");
      if (message) await expect(sent).resolves.toBeDefined();
      else await expect(sent).rejects.toThrow();
    });
    it(`can ${chat ? "" : "not "}open the chat`, async () => {
      expect(Boolean(await openConversation(alex(), target(label).id))).toBe(chat);
    });
    it(`can ${act ? "" : "not "}block or report`, async () => {
      expect(await canActOn(alex(), target(label).id)).toBe(act);
    });
  });

  describe("demo profiles", () => {
    it("are only visible to listed testers, matching emails without case", async () => {
      expect(isDemoTester("TESS@example.com")).toBe(true);
      expect(await canSeeProfile(people.tess, people.demo.id)).toBe(true);
      expect(await canSeeProfile(people.alex, people.demo.id)).toBe(false);
    });
  });

  describe("moderators", () => {
    const mod = { id: "moderator-without-profile", email: "MOD@example.com" };

    it("are only the listed emails, and nobody when the list is empty", () => {
      expect(isModerator(mod.email)).toBe(true);
      expect(isModerator(people.alex.email)).toBe(false);
      const saved = process.env.MODERATOR_EMAILS;
      process.env.MODERATOR_EMAILS = "";
      expect(isModerator(mod.email)).toBe(false);
      process.env.MODERATOR_EMAILS = saved;
    });

    it("see a reported person's photos while the report is open, and nobody else's", async () => {
      const profile = {
        firstName: "x",
        age: 30,
        gender: "woman" as const,
        isDemo: false,
        interests: [],
        photoIds: [],
      };
      await getDb().insert(reports).values({
        reporterId: people.alex.id,
        reportedId: people.outside.id,
        reason: "fake",
        profile,
      });
      expect(await canViewPhotos(mod, people.outside.id)).toBe(true);
      expect(await canViewPhotos(mod, people.visible.id)).toBe(false);
      // Not moderators: a report doesn't open anyone's photos to them.
      expect(await canViewPhotos(people.tess, people.outside.id)).toBe(false);
    });
  });

  describe("preferences and search (ADR 0037)", () => {
    const anyAge = { ageMin: 18, ageMax: 100 } as const;
    const NEARBY = { lng: 170.5, lat: -45.6 }; // about 30 km north of HOME

    it("changing your search never hides you from anyone", async () => {
      const searcher = await person("narrowSearch", "man");
      const her = await person("seesSearcher", "woman");
      await saveFilters(searcher.id, {
        genders: ["woman"],
        ageMin: 18,
        ageMax: 19,
        maxDistanceKm: 2,
      });
      expect(await isVisibleTo(searcher, her.id)).toBe(false);
      expect(await isVisibleTo(her, searcher.id)).toBe(true);
    });

    it("respects their age and distance preferences unless you untick it", async () => {
      const older = await person("prefersOlder", "woman");
      await savePreferences(older.id, {
        genders: ["man"],
        ageMin: 35,
        ageMax: 45,
        maxDistanceKm: 50,
      });
      const close = await person("prefersClose", "woman", { at: NEARBY });
      await savePreferences(close.id, { genders: ["man"], ...anyAge, maxDistanceKm: 10 });
      const searcher = await person("lookingWider", "man");
      await saveFilters(searcher.id, { genders: ["woman"], ...anyAge, maxDistanceKm: 50 });
      expect(await isVisibleTo(searcher, older.id)).toBe(false);
      expect(await isVisibleTo(searcher, close.id)).toBe(false);

      await saveFilters(searcher.id, {
        genders: ["woman"],
        ...anyAge,
        maxDistanceKm: 50,
        respectPreferences: false,
      });
      expect(await isVisibleTo(searcher, older.id)).toBe(true);
      expect(await isVisibleTo(searcher, close.id)).toBe(true);
      expect(await canViewPhotos(searcher, older.id)).toBe(true);
      // Neither sees him: he's outside their preferences, which their searches start from.
      expect(await isVisibleTo(older, searcher.id)).toBe(false);
      expect(await isVisibleTo(close, searcher.id)).toBe(false);
    });

    it("never shows anyone to people of a gender they aren't open to", async () => {
      const her = await person("openToWomen", "woman");
      await savePreferences(her.id, { genders: ["woman"], ...anyAge, maxDistanceKm: 50 });
      const man = await person("searchesWomen", "man");
      await saveFilters(man.id, {
        genders: ["woman"],
        ...anyAge,
        maxDistanceKm: 200,
        respectPreferences: false,
      });
      expect(await isVisibleTo(man, her.id)).toBe(false);
      expect(await canSeeProfile(man, her.id)).toBe(false);
      expect(await canViewPhotos(man, her.id)).toBe(false);
      await expect(likePerson(man, her.id)).rejects.toBeInstanceOf(NotAvailableError);
    });

    it("keeps a search inside your preferences", async () => {
      const him = await person("searchInside", "man");
      const everyone = {
        genders: ["woman", "man", "nonbinary"],
        ...anyAge,
        maxDistanceKm: 50,
      } as const;
      await expect(saveFilters(him.id, everyone)).rejects.toBeInstanceOf(OutsidePreferencesError);
      await savePreferences(him.id, everyone);
      await saveFilters(him.id, everyone);
      // Narrowing preferences again drops the search gender he's no longer open to.
      await savePreferences(him.id, { ...everyone, genders: ["woman"] });
      expect((await getFilters(him.id))?.interestedIn).toEqual(["woman"]);
    });
  });

  describe("gender options (ADR 0038)", () => {
    const anyAge = { ageMin: 18, ageMax: 100, maxDistanceKm: 50 } as const;

    it("lets people be open to any combination of genders, always both ways", async () => {
      const nb = await person("nbOpenToWomen", "nonbinary");
      await savePreferences(nb.id, { genders: ["woman"], ...anyAge });
      const her = await person("womanOpenToWomenAndNb", "woman");
      await savePreferences(her.id, { genders: ["woman", "nonbinary"], ...anyAge });
      const him = await person("manOpenToWomenAndNb", "man");
      await savePreferences(him.id, { genders: ["woman", "nonbinary"], ...anyAge });

      expect(await isVisibleTo(her, nb.id)).toBe(true);
      expect(await isVisibleTo(nb, her.id)).toBe(true);
      // He's open to non-binary people, but they aren't open to men.
      expect(await isVisibleTo(him, nb.id)).toBe(false);
      expect(await isVisibleTo(nb, him.id)).toBe(false);
    });

    it("never uses gender details for matching, and shows them only as chosen", async () => {
      const her = await person("transWoman", "woman");
      await getDb()
        .update(profiles)
        .set({ genderDetails: ["trans_woman"] })
        .where(eq(profiles.userId, her.id));
      const him = await person("seesTransWoman", "man");
      expect(await isVisibleTo(him, her.id)).toBe(true);
      expect(await isVisibleTo(her, him.id)).toBe(true);
      expect((await getVisibleProfile(him, her.id))?.genderDetails).toEqual(["Trans woman"]);
      expect((await getVisibleProfile(her, him.id))?.genderDetails).toEqual([]);
    });
  });

  describe("Premium features are checked on the server", () => {
    it("free people get the count but not the list, Premium gets both", async () => {
      const free = await person("freeLiked", "man");
      const paid = await person("paidLiked", "man");
      await givePremium(paid);
      await getDb()
        .insert(likes)
        .values([
          { likerId: people.visible.id, likedId: free.id },
          { likerId: people.visible.id, likedId: paid.id },
        ]);
      expect(await likesYou(free)).toEqual({ premium: false, total: 1 });
      const result = await likesYou(paid);
      expect(result.premium && result.people.map((p) => p.userId)).toEqual([people.visible.id]);
    });

    it("Premium sees and can like back everyone who liked them, whatever the filters", async () => {
      const free = await person("freeAdmirers", "man");
      const paid = await person("paidAdmirers", "man");
      await givePremium(paid);
      // Too far away for both, and someone who has since stopped looking for men.
      const far = await person("farLiker", "woman", { at: FAR });
      const picky = await person("pickyLiker", "woman");
      await getDb()
        .update(profiles)
        .set({ interestedIn: ["woman"] })
        .where(sql`${profiles.userId} = ${picky.id}`);
      // Still hidden: someone the Premium viewer blocked, and someone away for over a month.
      const blocked = await person("blockedLiker", "woman");
      await getDb().insert(blocks).values({ blockerId: paid.id, blockedId: blocked.id });
      const away = await person("awayLiker", "woman");
      await getDb()
        .update(profiles)
        .set({ lastActiveAt: sql`now() - interval '40 days'` })
        .where(sql`${profiles.userId} = ${away.id}`);
      for (const liker of [far, picky, blocked, away]) {
        await getDb()
          .insert(likes)
          .values([
            { likerId: liker.id, likedId: free.id },
            { likerId: liker.id, likedId: paid.id },
          ]);
      }

      // Free: the count, but no names, no profiles and no liking back.
      expect(await likesYou(free)).toEqual({ premium: false, total: 3 });
      expect(await canSeeProfile(free, far.id)).toBe(false);
      expect(await canViewPhotos(free, far.id)).toBe(false);
      await expect(likePerson(free, far.id)).rejects.toBeInstanceOf(NotAvailableError);

      // Premium: everyone who liked them, outside the filters or not.
      const result = await likesYou(paid);
      if (!result.premium) throw new Error("expected Premium");
      expect(result.total).toBe(2);
      expect(new Set(result.people.map((p) => p.userId))).toEqual(new Set([far.id, picky.id]));
      expect(result.people.every((p) => !p.fitsTheirPreferences)).toBe(true);
      expect(await canSeeProfile(paid, far.id)).toBe(true);
      expect(await canViewPhotos(paid, picky.id)).toBe(true);
      for (const hidden of [blocked, away]) {
        expect(await canSeeProfile(paid, hidden.id)).toBe(false);
        await expect(likePerson(paid, hidden.id)).rejects.toBeInstanceOf(NotAvailableError);
      }

      // Liking back makes a match, which they keep seeing; the list moves on.
      expect(await likePerson(paid, far.id)).toEqual({ matched: true });
      expect(await canSeeProfile(paid, far.id)).toBe(true);
      const after = await likesYou(paid);
      expect(after.premium && after.people.map((p) => p.userId)).toEqual([picky.id]);
    });

    it("undo, travel and saved searches refuse free people", async () => {
      const free = await person("freeUndo", "man");
      const paid = await person("paidUndo", "man");
      await givePremium(paid);
      for (const who of [free, paid]) await passPerson(who, people.visible.id);
      await expect(undoPass(free, people.visible.id)).rejects.toBeInstanceOf(PremiumRequiredError);
      await expect(undoPass(paid, people.visible.id)).resolves.toBeUndefined();
      const sydney = { lat: -33.87, lng: 151.21 };
      await expect(startTravel(free.id, sydney)).rejects.toBeInstanceOf(TravelError);
      await expect(startTravel(paid.id, sydney)).resolves.toMatchObject({ lat: -33.85 });
      await expect(saveCurrentSearch(free.id, "Mine")).rejects.toBeInstanceOf(SearchError);
      await expect(saveCurrentSearch(paid.id, "Mine")).resolves.toBeUndefined();
    });

    it("only Premium skips the daily like limit", async () => {
      const free = await person("freeLimit", "man");
      const paid = await person("paidLimit", "man");
      await givePremium(paid);
      await expect(likePerson(free, people.visible.id, 0)).rejects.toBeInstanceOf(LikeLimitError);
      await expect(likePerson(paid, people.visible.id, 0)).resolves.toBeDefined();
    });
  });
});
