"use server";
import { notFound } from "next/navigation";
import { refresh } from "next/cache";
import { requireUser } from "@/auth/session";
import { isDemoTester } from "@/discovery/testers";
import { MAX_UPLOAD_BYTES } from "@/photos/limits";
import { PhotoLimitError } from "@/photos/data";
import { PhotoRejectedError } from "@/photos/process";
import { consumeRateLimit } from "@/rate-limit";
import { addGagPhoto, checkGagInput, createGagProfile, GagError, removeGagProfile } from "./gag";

/** The gag edition is a demo tool: only listed testers can use it. */
async function requireTester() {
  const user = await requireUser();
  if (!isDemoTester(user.email)) notFound();
  const limit = await consumeRateLimit(`gag:${user.id}`, 60, 3600);
  if (!limit.allowed) throw new GagError("That's a lot of changes. Try again later.");
  return user;
}

export type GagResult = { message?: string; error?: string };

async function photoFrom(formData: FormData): Promise<Uint8Array> {
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) throw new GagError("Choose a photo.");
  if (file.size > MAX_UPLOAD_BYTES) throw new GagError("That photo is too large.");
  return new Uint8Array(await file.arrayBuffer());
}

function friendly(error: unknown): GagResult {
  if (
    error instanceof GagError ||
    error instanceof PhotoRejectedError ||
    error instanceof PhotoLimitError
  ) {
    return { error: error.message };
  }
  throw error;
}

export async function createGag(formData: FormData): Promise<GagResult> {
  try {
    const user = await requireTester();
    const input = checkGagInput({
      firstName: String(formData.get("firstName") ?? ""),
      age: Number(formData.get("age")),
      km: Number(formData.get("km")),
      bio: String(formData.get("bio") ?? ""),
    });
    await createGagProfile(user.id, input, await photoFrom(formData));
    refresh();
    return { message: `${input.firstName} is ready. She already likes you.` };
  } catch (error) {
    return friendly(error);
  }
}

export async function addGagPhotoAction(id: string, formData: FormData): Promise<GagResult> {
  try {
    await requireTester();
    await addGagPhoto(id, await photoFrom(formData));
    refresh();
    return { message: "Photo added." };
  } catch (error) {
    return friendly(error);
  }
}

export async function deleteGag(id: string): Promise<GagResult> {
  try {
    await requireTester();
    await removeGagProfile(id);
    refresh();
    return { message: "Deleted." };
  } catch (error) {
    return friendly(error);
  }
}
