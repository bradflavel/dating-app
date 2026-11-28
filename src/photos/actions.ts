"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/auth/session";
import { consumeRateLimit } from "@/rate-limit";
import { nextOnboardingStep, ProfileNotStartedError } from "@/profile/data";
import {
  addPhoto,
  LastPhotoError,
  listPhotos,
  movePhoto,
  PhotoLimitError,
  PhotoNotFoundError,
  removePhoto,
} from "./data";
import { MAX_PHOTOS, MAX_UPLOAD_BYTES, MIN_PHOTOS } from "./limits";
import { PhotoRejectedError } from "./process";

/**
 * Photo server actions. Each one reads the user from the session, validates its input,
 * and leaves the rules to src/photos/data.ts. Errors people can fix come back as
 * messages; anything else is thrown and logged.
 */
export type PhotoActionResult = { error?: string };

const photoId = z.uuid();

/**
 * Uploads are the most expensive thing anyone can ask for (decoding and storing an
 * image), so they're limited per hour; deleting and reordering have a looser limit.
 * Plenty for setting up a profile, a brake on loops.
 */
const UPLOADS_PER_HOUR = 20;
const CHANGES_PER_HOUR = 60;

async function slowDown(key: string, limit: number): Promise<PhotoActionResult | null> {
  const result = await consumeRateLimit(key, limit, 3600);
  return result.allowed ? null : { error: "That's a lot of photo changes. Try again later." };
}

function friendly(error: unknown): PhotoActionResult {
  if (
    error instanceof PhotoRejectedError ||
    error instanceof PhotoLimitError ||
    error instanceof LastPhotoError
  ) {
    return { error: error.message };
  }
  if (error instanceof PhotoNotFoundError) return { error: "That photo no longer exists." };
  if (error instanceof ProfileNotStartedError) redirect("/onboarding/about");
  throw error;
}

export async function uploadPhoto(formData: FormData): Promise<PhotoActionResult> {
  const user = await requireUser();
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo to upload." };
  if (file.size > MAX_UPLOAD_BYTES) return { error: "That photo is too large. Try a smaller one." };
  const slow = await slowDown(`photo-uploads:${user.id}`, UPLOADS_PER_HOUR);
  if (slow) return slow;
  try {
    await addPhoto(user.id, new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    return friendly(error);
  }
  refresh();
  return {};
}

export async function deletePhoto(id: string): Promise<PhotoActionResult> {
  const user = await requireUser();
  if (!photoId.safeParse(id).success) return { error: "That photo no longer exists." };
  const slow = await slowDown(`photo-changes:${user.id}`, CHANGES_PER_HOUR);
  if (slow) return slow;
  try {
    await removePhoto(user.id, id);
  } catch (error) {
    return friendly(error);
  }
  refresh();
  return {};
}

export async function reorderPhoto(id: string, to: number): Promise<PhotoActionResult> {
  const user = await requireUser();
  const input = z
    .object({
      id: photoId,
      to: z
        .number()
        .int()
        .min(0)
        .max(MAX_PHOTOS - 1),
    })
    .safeParse({ id, to });
  if (!input.success) return { error: "That move isn't possible." };
  const slow = await slowDown(`photo-changes:${user.id}`, CHANGES_PER_HOUR);
  if (slow) return slow;
  try {
    await movePhoto(user.id, input.data.id, input.data.to);
  } catch (error) {
    return friendly(error);
  }
  refresh();
  return {};
}

/** Leaves the photos step, but only once the profile has enough photos. */
export async function finishPhotos(): Promise<PhotoActionResult> {
  const user = await requireUser();
  if ((await listPhotos(user.id)).length < MIN_PHOTOS) {
    return { error: "Add at least one photo to continue." };
  }
  const next = await nextOnboardingStep(user.id);
  redirect(next ? `/onboarding/${next}` : "/home");
}
