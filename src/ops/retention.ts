import "server-only";
import { and, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { photos, reports } from "@/db/schema";
import { photoStorage, PREVIEW_PREFIX, type PhotoStorage } from "@/photos/storage";

/**
 * How long data is kept once it's no longer needed (ADR 0032). Run by the daily job.
 */

/** Resolved reports (and their copies of messages) are deleted this long after resolution. */
export const REPORT_RETENTION_DAYS = 365;
/** Files younger than this are never treated as orphaned: an upload may be mid-way. */
export const ORPHAN_GRACE_HOURS = 24;
/** Files previews wrote are deleted after this long; previews are short-lived. */
export const PREVIEW_FILE_DAYS = 14;

/**
 * Deletes resolved reports older than the retention period. Their message copies go with
 * them (cascade). Open reports are kept until a moderator resolves them.
 */
export async function deleteOldReports(): Promise<number> {
  const deleted = await getDb()
    .delete(reports)
    .where(
      and(
        sql`${reports.status} <> 'open'`,
        sql`${reports.resolvedAt} < now() - make_interval(days => ${REPORT_RETENTION_DAYS})`,
      ),
    )
    .returning({ id: reports.id });
  return deleted.length;
}

const PHOTO_FILE = /^photos\/([0-9a-f-]{36})\/[a-z]+\.webp$/;

/**
 * Deletes photo files that no photo record points to: left behind when deleting a photo
 * or an account couldn't reach storage, or written by a preview. Only files this app
 * names (`photos/<id>/<size>.webp`, or anything under the preview prefix) are ever
 * touched, and only once they're old enough not to be an upload in progress.
 */
export async function deleteOrphanedPhotoFiles(
  storage: PhotoStorage = photoStorage(),
): Promise<number> {
  const now = Date.now();
  const hours = (date: Date) => (now - date.getTime()) / 3_600_000;
  const stale: string[] = [];
  const byPhoto = new Map<string, string[]>();

  for await (const file of storage.list()) {
    if (file.pathname.startsWith(PREVIEW_PREFIX)) {
      if (hours(file.uploadedAt) > PREVIEW_FILE_DAYS * 24) stale.push(file.pathname);
      continue;
    }
    const match = PHOTO_FILE.exec(file.pathname);
    if (!match || hours(file.uploadedAt) < ORPHAN_GRACE_HOURS) continue;
    byPhoto.set(match[1], [...(byPhoto.get(match[1]) ?? []), file.pathname]);
  }

  const ids = [...byPhoto.keys()];
  for (let i = 0; i < ids.length; i += 500) {
    const batch = ids.slice(i, i + 500);
    const existing = await getDb()
      .select({ id: photos.id })
      .from(photos)
      .where(inArray(photos.id, batch));
    const kept = new Set(existing.map((r) => r.id));
    for (const id of batch) if (!kept.has(id)) stale.push(...byPhoto.get(id)!);
  }

  for (let i = 0; i < stale.length; i += 500) await storage.delete(stale.slice(i, i + 500));
  return stale.length;
}
