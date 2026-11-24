"use server";
import { redirect } from "next/navigation";
import { requireUser } from "@/auth/session";
import type { FormState } from "@/profile/actions";
import { fieldErrors } from "@/profile/validation";
import { consumeRateLimit } from "@/rate-limit";
import { saveFilters } from "./data";
import { filtersSchema } from "./validation";

/** Filter changes per person per hour (ADR 0020). Plenty for real use. */
const FILTER_CHANGES_PER_HOUR = 60;

export async function submitFilters(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = filtersSchema.safeParse({
    showMe: fd.get("showMe"),
    ageMin: Number(fd.get("ageMin")),
    ageMax: Number(fd.get("ageMax")),
    maxDistanceKm: Number(fd.get("maxDistanceKm")),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const limit = await consumeRateLimit(`filters:${user.id}`, FILTER_CHANGES_PER_HOUR, 3600);
  if (!limit.allowed) {
    return { errors: { form: "You've changed your filters a lot recently. Try again later." } };
  }
  await saveFilters(user.id, parsed.data);
  redirect("/discover");
}
