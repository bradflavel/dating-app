// @vitest-environment node
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { InvalidMessageError, listConversations, openConversation, sendMessage } from "@/chat/data";
import { getDb, resetDbForTests } from "@/db/client";
import { contactDetails, messages, photos, profiles, users } from "@/db/schema";
import type { Viewer } from "@/discovery/data";
import { resetServerEnvForTests } from "@/env";
import { likePerson } from "@/likes/data";
import { reportPerson } from "@/safety/data";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import { getContactDetails, saveContactDetails } from "./data";

const adminUrl = process.env.TEST_DATABASE_URL;
const opener = "Hi! I saw you like hiking. What's the best trail near here?";

describe.skipIf(!adminUrl)("contact sharing (real Postgres)", () => {
  let database: TestDatabase;
  const savedUrl = process.env.DATABASE_URL;
  const savedTesters = process.env.DEMO_TESTER_EMAILS;

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
  }, 60_000);

  afterEach(async () => {
    await getDb().delete(users);
    if (savedTesters === undefined) delete process.env.DEMO_TESTER_EMAILS;
    else process.env.DEMO_TESTER_EMAILS = savedTesters;
  });

  afterAll(async () => {
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  async function person(name: string, gender: "man" | "woman", isDemo = false): Promise<Viewer> {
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
        isDemo,
      });
    await getDb().insert(photos).values({ userId: id, position: 0, width: 900, height: 1200 });
    return { id, email };
  }

  async function matched(a: Viewer, b: Viewer) {
    await likePerson(a, b.id);
    await likePerson(b, a.id);
  }

  /** Alternating messages, starting with `a`, `rounds` each. */
  async function chat(a: Viewer, b: Viewer, rounds: number) {
    for (let i = 0; i < rounds; i++) {
      await sendMessage(a, b.id, i === 0 ? opener : `Message ${i} from A`);
      await sendMessage(b, a.id, `Message ${i} from B`);
    }
  }

  it("saves only details that check out, and replaces the whole set", async () => {
    const alex = await person("Alex", "man");
    expect(
      await saveContactDetails(alex.id, { instagram: "sam..jones", whatsapp: "+61 400 123 456" }),
    ).toEqual({ invalid: ["instagram"] });
    expect(await getContactDetails(alex.id)).toEqual([]);

    await saveContactDetails(alex.id, {
      instagram: "https://instagram.com/alex.k/",
      whatsapp: "+61 400 123 456",
    });
    expect(await getContactDetails(alex.id)).toEqual([
      { kind: "instagram", value: "alex.k" },
      { kind: "whatsapp", value: "+61 400 123 456" },
    ]);
    // A blank entry removes that app.
    await saveContactDetails(alex.id, { instagram: "", whatsapp: "+61 400 123 999" });
    expect(await getContactDetails(alex.id)).toEqual([
      { kind: "whatsapp", value: "+61 400 123 999" },
    ]);
  });

  it("shares a saved detail as a card only once each person has sent 3 messages", async () => {
    const alex = await person("Alex", "man");
    const maya = await person("Maya", "woman");
    await matched(alex, maya);
    await saveContactDetails(alex.id, { instagram: "@alex.k" });

    await chat(alex, maya, 2);
    expect((await openConversation(alex, maya.id))?.canShareContact).toBe(false);
    await expect(sendMessage(alex, maya.id, { contact: "instagram" })).rejects.toThrow(
      InvalidMessageError,
    );

    // Alex sends a third; Maya hasn't yet, so still no.
    await sendMessage(alex, maya.id, "Message 2 from A");
    await expect(sendMessage(alex, maya.id, { contact: "instagram" })).rejects.toThrow(
      "once you've each sent 3 messages",
    );
    await sendMessage(maya, alex.id, "Message 2 from B");
    expect((await openConversation(alex, maya.id))?.canShareContact).toBe(true);

    // Something not saved can't be shared.
    await expect(sendMessage(alex, maya.id, { contact: "whatsapp" })).rejects.toThrow(
      "isn't in your contact details",
    );
    await sendMessage(alex, maya.id, { contact: "instagram" });

    const forMaya = await openConversation(maya, alex.id);
    expect(forMaya?.messages.at(-1)).toMatchObject({
      mine: false,
      body: "Instagram: @alex.k",
      contact: { kind: "instagram", value: "alex.k" },
    });
    expect((await listConversations(maya.id))[0].lastBody).toBe("Instagram: @alex.k");

    // The card keeps what was shared, even after Alex changes or removes it.
    await saveContactDetails(alex.id, {});
    expect((await openConversation(maya, alex.id))?.messages.at(-1)?.contact).toEqual({
      kind: "instagram",
      value: "alex.k",
    });
  });

  it("keeps a shared card in a report's copy of the chat", async () => {
    const alex = await person("Alex", "man");
    const maya = await person("Maya", "woman");
    await matched(alex, maya);
    await saveContactDetails(alex.id, { telegram: "alex_kay" });
    await chat(alex, maya, 3);
    await sendMessage(alex, maya.id, { contact: "telegram" });
    const [card] = await getDb()
      .select({ id: messages.id })
      .from(messages)
      .where(sql`${messages.contactKind} is not null`);

    await reportPerson(maya, alex.id, {
      reason: "harassment",
      details: "",
      messageId: card.id,
    });
    const [report] = await getDb()
      .execute<{ message_id: string }>(sql`select message_id from reports`)
      .then((r) => r.rows);
    expect(report.message_id).toBe(card.id);
  });

  it("lets testers share with demo people, who only ever answer the opener", async () => {
    const alex = await person("Alex", "man");
    const demo = await person("Demo", "woman", true);
    process.env.DEMO_TESTER_EMAILS = alex.email;
    await matched(alex, demo);
    await saveContactDetails(alex.id, { phone: "+61 400 123 456" });

    // Not before saying hello.
    await expect(sendMessage(alex, demo.id, { contact: "phone" })).rejects.toThrow(
      InvalidMessageError,
    );
    await sendMessage(alex, demo.id, opener);
    expect((await openConversation(alex, demo.id))?.canShareContact).toBe(true);
    await sendMessage(alex, demo.id, { contact: "phone" });
  });

  it("deletes saved details with the account", async () => {
    const alex = await person("Alex", "man");
    await saveContactDetails(alex.id, { snapchat: "alexk" });
    await getDb().delete(users);
    expect(await getDb().select().from(contactDetails)).toEqual([]);
  });
});
