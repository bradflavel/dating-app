// @vitest-environment node
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db/client";
import { photos, users } from "@/db/schema";
import { resetServerEnvForTests } from "@/env";
import { ProfileNotStartedError, saveAbout } from "@/profile/data";
import { createTestDatabase, type TestDatabase } from "@/test/database";
import {
  addPhoto,
  getPhotoFile,
  LastPhotoError,
  listPhotos,
  movePhoto,
  PhotoLimitError,
  PhotoNotFoundError,
  photoPath,
  removePhoto,
} from "./data";
import { MAX_PHOTOS } from "./limits";
import { PhotoRejectedError } from "./process";
import { memoryStorage, setPhotoStorageForTests } from "./storage";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("photo data (real Postgres)", () => {
  let database: TestDatabase;
  let storage: ReturnType<typeof memoryStorage>;
  let jpeg: Buffer;
  const savedUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    database = await createTestDatabase(adminUrl!);
    process.env.DATABASE_URL = database.url;
    resetServerEnvForTests();
    await resetDbForTests();
    jpeg = await sharp({
      create: { width: 900, height: 1200, channels: 3, background: { r: 10, g: 120, b: 200 } },
    })
      .jpeg()
      .toBuffer();
  }, 60_000);

  beforeEach(() => {
    storage = memoryStorage();
    setPhotoStorageForTests(storage);
  });

  afterAll(async () => {
    setPhotoStorageForTests(undefined);
    await resetDbForTests();
    if (savedUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedUrl;
    resetServerEnvForTests();
    await database?.drop();
  });

  async function newProfile(): Promise<string> {
    const id = randomUUID();
    await getDb()
      .insert(users)
      .values({ id, name: "Test User", email: `${id}@example.com` });
    await saveAbout(id, {
      firstName: "Alex",
      birthdate: "1996-06-12",
      gender: "man",
      openTo: ["woman"],
    });
    return id;
  }

  const order = async (userId: string) => (await listPhotos(userId)).map((p) => p.id);
  const viewer = (id: string) => ({ id, email: `${id}@example.com` });

  it("stores processed files and records the photo in order", async () => {
    const userId = await newProfile();
    const first = await addPhoto(userId, jpeg);
    const second = await addPhoto(userId, jpeg);

    expect(await order(userId)).toEqual([first.id, second.id]);
    expect([...storage.files.keys()].sort()).toEqual(
      [
        photoPath(first.id, "large"),
        photoPath(first.id, "thumb"),
        photoPath(second.id, "large"),
        photoPath(second.id, "thumb"),
      ].sort(),
    );
    // Stored paths contain only the random photo id, nothing about the owner.
    expect([...storage.files.keys()].some((p) => p.includes(userId))).toBe(false);
    const [row] = await listPhotos(userId);
    expect([row.width, row.height]).toEqual([900, 1200]);
  });

  it("refuses photos before the profile is started", async () => {
    const id = randomUUID();
    await getDb()
      .insert(users)
      .values({ id, name: "No Profile", email: `${id}@example.com` });
    await expect(addPhoto(id, jpeg)).rejects.toBeInstanceOf(ProfileNotStartedError);
    expect(storage.files.size).toBe(0);
  });

  it("rejects files that aren't photos without storing anything", async () => {
    const userId = await newProfile();
    await expect(addPhoto(userId, Buffer.from("not a photo"))).rejects.toBeInstanceOf(
      PhotoRejectedError,
    );
    expect(storage.files.size).toBe(0);
    expect(await listPhotos(userId)).toEqual([]);
  });

  it(`allows at most ${MAX_PHOTOS} photos, even when uploads race`, async () => {
    const userId = await newProfile();
    const results = await Promise.allSettled(
      Array.from({ length: MAX_PHOTOS + 2 }, () => addPhoto(userId, jpeg)),
    );
    const rejected = results.filter((r) => r.status === "rejected");
    expect(rejected).toHaveLength(2);
    for (const r of rejected) expect(r.reason).toBeInstanceOf(PhotoLimitError);

    const rows = await listPhotos(userId);
    expect(rows.map((p) => p.position)).toEqual([0, 1, 2, 3, 4, 5]);
    // Files from the refused uploads were cleaned up.
    expect(storage.files.size).toBe(MAX_PHOTOS * 2);
  });

  it("removes a photo and its files, closing the gap in the order", async () => {
    const userId = await newProfile();
    const [a, b, c] = [
      await addPhoto(userId, jpeg),
      await addPhoto(userId, jpeg),
      await addPhoto(userId, jpeg),
    ];

    await removePhoto(userId, b.id);
    expect(await order(userId)).toEqual([a.id, c.id]);
    expect((await listPhotos(userId)).map((p) => p.position)).toEqual([0, 1]);
    expect(storage.files.has(photoPath(b.id, "large"))).toBe(false);
    expect(storage.files.has(photoPath(a.id, "large"))).toBe(true);
  });

  it("won't remove someone's only photo", async () => {
    const userId = await newProfile();
    const only = await addPhoto(userId, jpeg);
    await expect(removePhoto(userId, only.id)).rejects.toBeInstanceOf(LastPhotoError);
    expect(await order(userId)).toEqual([only.id]);
  });

  it("reorders photos, including making one the main photo", async () => {
    const userId = await newProfile();
    const [a, b, c, d] = [
      await addPhoto(userId, jpeg),
      await addPhoto(userId, jpeg),
      await addPhoto(userId, jpeg),
      await addPhoto(userId, jpeg),
    ];

    await movePhoto(userId, c.id, 0);
    expect(await order(userId)).toEqual([c.id, a.id, b.id, d.id]);

    await movePhoto(userId, c.id, 2);
    expect(await order(userId)).toEqual([a.id, b.id, c.id, d.id]);

    // Out-of-range moves are clamped rather than leaving gaps.
    await movePhoto(userId, a.id, 99);
    expect(await order(userId)).toEqual([b.id, c.id, d.id, a.id]);
    await movePhoto(userId, a.id, -5);
    expect(await order(userId)).toEqual([a.id, b.id, c.id, d.id]);
    expect((await listPhotos(userId)).map((p) => p.position)).toEqual([0, 1, 2, 3]);
  });

  it("never lets one person change or see another person's photos", async () => {
    const owner = await newProfile();
    const other = await newProfile();
    const [a] = [await addPhoto(owner, jpeg), await addPhoto(owner, jpeg)];
    await addPhoto(other, jpeg);

    await expect(removePhoto(other, a.id)).rejects.toBeInstanceOf(PhotoNotFoundError);
    await expect(movePhoto(other, a.id, 0)).rejects.toBeInstanceOf(PhotoNotFoundError);
    expect(await getPhotoFile(viewer(other), a.id, "large")).toBeNull();

    expect(await getPhotoFile(viewer(owner), a.id, "large")).not.toBeNull();
    expect(await getPhotoFile(viewer(owner), randomUUID(), "large")).toBeNull();
    expect((await listPhotos(owner)).length).toBe(2);
  });

  it("deletes photo records with the account", async () => {
    const userId = await newProfile();
    await addPhoto(userId, jpeg);
    await getDb().delete(users).where(eq(users.id, userId));
    expect(await getDb().select().from(photos).where(eq(photos.userId, userId))).toEqual([]);
  });
});
