"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/auth/session";
import type { FormState } from "@/profile/actions";
import { fieldErrors } from "@/profile/validation";
import { consumeRateLimit } from "@/rate-limit";
import { OutsidePreferencesError, saveFilters, savePreferences, setDiscoverView } from "./data";
import { FILTER_FIELDS } from "./filter-fields";
import { FilterNotAllowedError, saveFilterSettings } from "./filters";
import { DISCOVER_VIEW_VALUES } from "./options";
import { filterSettingsSchema, filtersSchema, preferencesSchema } from "./validation";

/** Filter changes per person per hour (ADR 0020). Plenty for real use. */
const FILTER_CHANGES_PER_HOUR = 60;

export async function submitFilters(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = filtersSchema.safeParse({
    genders: fd.getAll("genders").map(String),
    ageMin: Number(fd.get("ageMin")),
    ageMax: Number(fd.get("ageMax")),
    maxDistanceKm: Number(fd.get("maxDistanceKm")),
    respectPreferences: fd.get("respectPreferences") === "on",
    hideLiked: fd.get("hideLiked") === "on",
    showPassed: fd.get("showPassed") === "on",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const settings = filterSettingsSchema.safeParse(
    FILTER_FIELDS.map((field) => ({
      field,
      values: fd.getAll(`filter.${field}`).map(String),
      dealbreaker: fd.get(`dealbreaker.${field}`) === "on",
    })),
  );
  if (!settings.success) return { errors: { form: "Those filters couldn't be saved." } };

  const limit = await consumeRateLimit(`filters:${user.id}`, FILTER_CHANGES_PER_HOUR, 3600);
  if (!limit.allowed) {
    return { errors: { form: "You've changed your filters a lot recently. Try again later." } };
  }
  try {
    await saveFilterSettings(user.id, settings.data);
  } catch (error) {
    if (error instanceof FilterNotAllowedError) return { errors: { [error.field]: error.message } };
    throw error;
  }
  try {
    await saveFilters(user.id, parsed.data);
  } catch (error) {
    if (error instanceof OutsidePreferencesError) return { errors: { genders: error.message } };
    throw error;
  }
  redirect("/discover");
}

/** Preference changes per person per hour. They decide who sees you, so they change rarely. */
const PREFERENCE_CHANGES_PER_HOUR = 30;

/** Saves who you're open to (ADR 0037), then goes back to your search. */
export async function submitPreferences(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = preferencesSchema.safeParse({
    genders: fd.getAll("genders").map(String),
    ageMin: Number(fd.get("ageMin")),
    ageMax: Number(fd.get("ageMax")),
    maxDistanceKm: Number(fd.get("maxDistanceKm")),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const limit = await consumeRateLimit(`preferences:${user.id}`, PREFERENCE_CHANGES_PER_HOUR, 3600);
  if (!limit.allowed) {
    return { errors: { form: "You've changed your preferences a lot recently. Try again later." } };
  }
  await savePreferences(user.id, parsed.data);
  redirect("/filters");
}

/** Switches Discover between list, grid and swipe, and remembers it (Phase 4d). */
export async function chooseView(view: string): Promise<void> {
  const user = await requireUser();
  const parsed = z.enum(DISCOVER_VIEW_VALUES).safeParse(view);
  if (!parsed.success) return;
  await setDiscoverView(user.id, parsed.data);
  refresh();
}
