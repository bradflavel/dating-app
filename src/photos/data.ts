import "server-only";
import { CROWD_PREFIX, crowdPhotoPath } from "@/demo/crowd";
import { randomUUID } from "node:crypto";
import { and, asc, count, eq, gt, gte, lt, lte, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { photos, profiles } from "@/db/schema";
import { ProfileNotStartedError } from "@/profile/data";
import type { Viewer } from "@/discovery/data";
import { canViewPhotos } from "./access";
import { MAX_PHOTOS, MIN_PHOTOS, PHOTO_VARIANTS, type PhotoVariant } from "./limits";
import { processPhoto } from "./process";
import { photoStorage } from "./storage";

/**
 * Photo data access (ADR 0019). Like the profile layer, every function takes the user id
 * from the server-side session, and every change only touches that user's own photos.
 * Changes run in a transaction that locks the profile row, so two uploads at once can't
 * both squeeze past the limit or end up with the same position.
 */

export class PhotoLimitError extends Error {
  constructor() {
    super(`You can have up to ${MAX_PHOTOS} photos. Remove one to add another.`);
  }
}

export class PhotoNotFoundError extends Error {
  constructor() {
    super("That photo doesn't exist");
  }
}

export class LastPhotoError extends Error {
  constructor() {
    super("Add another photo before removing this one. Your profile needs at least one.");
  }
}

/** Storage path for one stored size of a photo. Uses only the random photo id. */
export const photoPath = (photoId: string, variant: PhotoVariant) =>
  `photos/${photoId}/${variant}.webp`;

const allPaths = (photoId: string) => PHOTO_VARIANTS.map((v) => photoPath(photoId, v));

export async function listPhotos(userId: string) {
  return getDb()
    .select({
      id: photos.id,
      position: photos.position,
      width: photos.width,
      height: photos.height,
    })
    .from(photos)
    .where(eq(photos.userId, userId))
    .orderBy(asc(photos.position));
}

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

async function lockProfile(tx: Tx, userId: string) {
  const [profile] = await tx
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .for("update");
  if (!profile) throw new ProfileNotStartedError();
}

async function photoCount(tx: Tx, userId: string): Promise<number> {
  const [row] = await tx.select({ n: count() }).from(photos).where(eq(photos.userId, userId));
  return row.n;
}

/**
 * Processes an upload (rejecting anything that isn't a real photo, stripping metadata),
 * stores it, then records it as the user's last photo.
 */
export async function addPhoto(userId: string, upload: Uint8Array): Promise<{ id: string }> {
  // Cheap check first, so someone at the limit doesn't pay for image processing.
  const existing = await listPhotos(userId);
  if (existing.length >= MAX_PHOTOS) throw new PhotoLimitError();

  const processed = await processPhoto(upload);
  const id = randomUUID();
  const storage = photoStorage();
  try {
    await Promise.all(
      PHOTO_VARIANTS.map((v) => storage.put(photoPath(id, v), processed.files[v], "image/webp")),
    );
    await getDb().transaction(async (tx) => {
      await lockProfile(tx, userId);
      const n = await photoCount(tx, userId);
      if (n >= MAX_PHOTOS) throw new PhotoLimitError();
      await tx.insert(photos).values({
        id,
        userId,
        position: n,
        width: processed.width,
        height: processed.height,
      });
    });
  } catch (error) {
    // Nothing should be left in storage for a photo that isn't recorded.
    await storage.delete(allPaths(id)).catch(() => undefined);
    throw error;
  }
  return { id };
}

export async function removePhoto(userId: string, photoId: string): Promise<void> {
  await getDb().transaction(async (tx) => {
    await lockProfile(tx, userId);
    const [photo] = await tx
      .select({ position: photos.position })
      .from(photos)
      .where(and(eq(photos.id, photoId), eq(photos.userId, userId)));
    if (!photo) throw new PhotoNotFoundError();
    if ((await photoCount(tx, userId)) <= MIN_PHOTOS) throw new LastPhotoError();

    await tx.delete(photos).where(eq(photos.id, photoId));
    await tx
      .update(photos)
      .set({ position: sql`${photos.position} - 1` })
      .where(and(eq(photos.userId, userId), gt(photos.position, photo.position)));
  });
  // After the row is gone, so a failure here can only leave an unreachable file behind,
  // never a photo that's listed but missing.
  await photoStorage()
    .delete(allPaths(photoId))
    .catch((error: unknown) => {
      console.error("Couldn't delete stored files for a removed photo", photoId, error);
    });
}

/** Moves a photo to a new position (0 = main), shifting the others to make room. */
export async function movePhoto(userId: string, photoId: string, to: number): Promise<void> {
  await getDb().transaction(async (tx) => {
    await lockProfile(tx, userId);
    const [photo] = await tx
      .select({ position: photos.position })
      .from(photos)
      .where(and(eq(photos.id, photoId), eq(photos.userId, userId)));
    if (!photo) throw new PhotoNotFoundError();
    const target = Math.max(0, Math.min(to, (await photoCount(tx, userId)) - 1));
    const from = photo.position;
    if (target === from) return;

    const mine = eq(photos.userId, userId);
    if (target < from) {
      await tx
        .update(photos)
        .set({ position: sql`${photos.position} + 1` })
        .where(and(mine, gte(photos.position, target), lt(photos.position, from)));
    } else {
      await tx
        .update(photos)
        .set({ position: sql`${photos.position} - 1` })
        .where(and(mine, gt(photos.position, from), lte(photos.position, target)));
    }
    await tx.update(photos).set({ position: target }).where(eq(photos.id, photoId));
  });
}

/**
 * A stored photo file, if the viewer is allowed to see it. Returns null both when the
 * photo doesn't exist and when it's not theirs to see, so the response can't be used to
 * discover which photo ids exist.
 */
export async function getPhotoFile(viewer: Viewer, photoId: string, variant: PhotoVariant) {
  const [photo] = await getDb()
    .select({ ownerId: photos.userId })
    .from(photos)
    .where(eq(photos.id, photoId));
  if (!photo || !(await canViewPhotos(viewer, photo.ownerId))) return null;
  // Load-test crowd photos share a small pool of generated images (src/demo/crowd.ts).
  const path = photo.ownerId.startsWith(CROWD_PREFIX)
    ? crowdPhotoPath(photoId, variant)
    : photoPath(photoId, variant);
  return photoStorage().get(path);
}
