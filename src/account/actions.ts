"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/auth/session";
import { consumeRateLimit } from "@/rate-limit";
import { AccountDeletionError, deleteAccount } from "./delete";
import { CONFIRM_WORD } from "./options";

export type DeleteResult = { error?: string };

export async function deleteMyAccount(_: DeleteResult, formData: FormData): Promise<DeleteResult> {
  const user = await requireUser();
  const typed = String(formData.get("confirm") ?? "")
    .trim()
    .toLowerCase();
  if (typed !== CONFIRM_WORD) return { error: `Type "${CONFIRM_WORD}" to confirm.` };
  if (!(await consumeRateLimit(`account-delete:${user.id}`, 5, 3600)).allowed) {
    return { error: "Please wait a little before trying again." };
  }
  try {
    await deleteAccount(user.id);
  } catch (error) {
    if (error instanceof AccountDeletionError) return { error: error.message };
    throw error;
  }
  // The session went with the account; clear the now-useless cookies as well.
  const jar = await cookies();
  for (const cookie of jar.getAll()) {
    if (cookie.name.includes("better-auth")) jar.delete(cookie.name);
  }
  redirect("/?deleted=1");
}
