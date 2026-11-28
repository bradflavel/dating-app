import "server-only";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { del, get, list, put } from "@vercel/blob";

/**
 * Where photo files live (ADR 0019). Production uses a private Vercel Blob store, so a
 * file can only be read with the store's credentials, i.e. through this app's
 * /photos route, which checks who's asking. Nothing is publicly reachable by URL.
 *
 * Kept behind a small interface so tests and local runs don't need Vercel, and so moving
 * to S3 or R2 later only touches this file.
 */
export interface PhotoStorage {
  put(pathname: string, body: Buffer, contentType: string): Promise<void>;
  /** The file's bytes, or null if it doesn't exist. */
  get(pathname: string): Promise<{ body: ReadableStream<Uint8Array>; contentType: string } | null>;
  delete(pathnames: string[]): Promise<void>;
  /** Every stored file, for the clean-up of files no record points to (ADR 0032). */
  list(): AsyncIterable<StoredFile>;
}

export type StoredFile = { pathname: string; uploadedAt: Date };

const vercelBlob: PhotoStorage = {
  async put(pathname, body, contentType) {
    await put(pathname, body, {
      access: "private",
      contentType,
      addRandomSuffix: false,
      allowOverwrite: false,
    });
  },
  async get(pathname) {
    const result = await get(pathname, { access: "private" });
    if (!result || result.statusCode !== 200) return null;
    return { body: result.stream, contentType: result.blob.contentType };
  },
  async delete(pathnames) {
    if (pathnames.length > 0) await del(pathnames);
  },
  async *list() {
    let cursor: string | undefined;
    do {
      const page = await list({ cursor, limit: 1000 });
      for (const blob of page.blobs) yield { pathname: blob.pathname, uploadedAt: blob.uploadedAt };
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  },
};

/**
 * Files in a local folder, for running the app without Vercel. A folder rather than memory
 * because Next bundles routes separately, so in-memory state isn't shared between the
 * upload action and the route that serves photos.
 */
function folderStorage(root: string): PhotoStorage {
  const base = resolve(root);
  const fileFor = (pathname: string) => {
    const file = resolve(join(base, pathname));
    if (!file.startsWith(base + "/")) throw new Error("Invalid photo path");
    return file;
  };
  return {
    async put(pathname, body) {
      const file = fileFor(pathname);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, body, { flag: "wx" });
    },
    async get(pathname) {
      try {
        const bytes = await readFile(fileFor(pathname));
        return { body: new Blob([new Uint8Array(bytes)]).stream(), contentType: "image/webp" };
      } catch {
        return null;
      }
    },
    async delete(pathnames) {
      await Promise.all(pathnames.map((p) => rm(fileFor(p), { force: true })));
    },
    async *list() {
      const entries = await readdir(base, { recursive: true, withFileTypes: true }).catch(() => []);
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        const file = join(entry.parentPath, entry.name);
        yield { pathname: relative(base, file), uploadedAt: (await stat(file)).mtime };
      }
    },
  };
}

/** In-memory storage for unit and integration tests. `uploaded` can be changed to age files. */
export function memoryStorage(): PhotoStorage & {
  files: Map<string, Buffer>;
  uploaded: Map<string, Date>;
} {
  const files = new Map<string, Buffer>();
  const uploaded = new Map<string, Date>();
  return {
    files,
    uploaded,
    async put(pathname, body) {
      if (files.has(pathname)) throw new Error(`${pathname} already exists`);
      files.set(pathname, body);
      uploaded.set(pathname, new Date());
    },
    async get(pathname) {
      const file = files.get(pathname);
      if (!file) return null;
      return { body: new Blob([new Uint8Array(file)]).stream(), contentType: "image/webp" };
    },
    async delete(pathnames) {
      for (const p of pathnames) {
        files.delete(p);
        uploaded.delete(p);
      }
    },
    async *list() {
      for (const pathname of [...files.keys()]) {
        yield { pathname, uploadedAt: uploaded.get(pathname) ?? new Date() };
      }
    },
  };
}

/** Where preview deployments keep the files they write. */
export const PREVIEW_PREFIX = "previews/";

/**
 * Storage for preview deployments, which can read production's files but never change
 * them (ADR 0019, update 2026-11-25).
 *
 * Previews share production's Blob store, and their database starts as a copy of
 * production's, so the photos they list are production's files. Writes and deletes go
 * under their own prefix; reads try the preview's copy first, then production's. Without
 * this, removing demo profiles or a photo on a preview deleted the files production
 * still uses.
 */
export function previewSafe(inner: PhotoStorage, prefix = PREVIEW_PREFIX): PhotoStorage {
  return {
    put: (pathname, body, contentType) => inner.put(prefix + pathname, body, contentType),
    async get(pathname) {
      return (await inner.get(prefix + pathname)) ?? inner.get(pathname);
    },
    delete: (pathnames) => inner.delete(pathnames.map((p) => prefix + p)),
    // Only the preview's own files, named as the preview sees them.
    async *list() {
      for await (const file of inner.list()) {
        if (file.pathname.startsWith(prefix)) {
          yield { ...file, pathname: file.pathname.slice(prefix.length) };
        }
      }
    },
  };
}

let storage: PhotoStorage | undefined;

export function photoStorage(): PhotoStorage {
  if (storage) return storage;
  // On Vercel, BLOB_STORE_ID plus the deployment's short-lived OIDC credentials (the
  // default for new Blob connections). A static BLOB_READ_WRITE_TOKEN also works.
  if (process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN) {
    return (storage =
      process.env.VERCEL_ENV === "production" ? vercelBlob : previewSafe(vercelBlob));
  }
  // Local-only. Refused on Vercel, so a missing Blob store fails loudly instead of
  // writing photos somewhere temporary.
  if (process.env.PHOTO_STORAGE_DIR && !process.env.VERCEL) {
    return (storage = folderStorage(process.env.PHOTO_STORAGE_DIR));
  }
  throw new Error(
    "Photo storage isn't configured: connect a private Vercel Blob store to the project (BLOB_STORE_ID), or set PHOTO_STORAGE_DIR when running locally.",
  );
}

/** Test helper: swap in a storage implementation (or reset with undefined). */
export function setPhotoStorageForTests(next: PhotoStorage | undefined): void {
  storage = next;
}
