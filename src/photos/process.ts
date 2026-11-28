import "server-only";
import sharp, { type Metadata } from "sharp";
import { MAX_UPLOAD_BYTES, MIN_DIMENSION, VARIANTS, type PhotoVariant } from "./limits";

/**
 * Turns an untrusted upload into the files that get stored (ADR 0019).
 *
 * - Only real JPEG, PNG or WebP images are accepted, judged by decoding the file, not by
 *   its name or the type the browser claims.
 * - Every stored file is re-encoded from the decoded pixels. Metadata such as EXIF, which
 *   often includes the exact GPS position a photo was taken at, is never copied across.
 * - The phone's orientation flag is applied to the pixels first, so photos stay upright.
 */

export class PhotoRejectedError extends Error {}

const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp"]);
/**
 * Refuse decompression bombs: a small file that decodes to an enormous image. Browsers
 * shrink photos to about 2048 px (~4 MP) before upload, so 25 MP leaves room for a phone
 * photo sent as-is while keeping a decode to about 100 MB.
 */
const MAX_INPUT_PIXELS = 25_000_000;

export type ProcessedPhoto = {
  width: number;
  height: number;
  files: Record<PhotoVariant, Buffer>;
};

export async function processPhoto(input: Uint8Array): Promise<ProcessedPhoto> {
  if (input.byteLength === 0) throw new PhotoRejectedError("That file is empty.");
  if (input.byteLength > MAX_UPLOAD_BYTES) {
    throw new PhotoRejectedError("That photo is too large. Try a smaller one.");
  }

  const image = () =>
    sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error", animated: false });

  let meta: Metadata;
  try {
    meta = await image().metadata();
  } catch {
    throw new PhotoRejectedError("That file isn't a photo we can read. Use a JPEG, PNG or WebP.");
  }
  if (!meta.format || !ACCEPTED_FORMATS.has(meta.format)) {
    throw new PhotoRejectedError("Use a JPEG, PNG or WebP photo.");
  }
  // Orientations 5–8 are rotated 90°, so the stored width and height swap.
  const rotated = (meta.orientation ?? 1) >= 5;
  const width = rotated ? meta.height : meta.width;
  const height = rotated ? meta.width : meta.height;
  if (!width || !height || Math.min(width, height) < MIN_DIMENSION) {
    throw new PhotoRejectedError(
      `That photo is too small. It needs to be at least ${MIN_DIMENSION} pixels on each side.`,
    );
  }

  try {
    // One size at a time, so a large photo is only decoded once at any moment.
    const entries: (readonly [PhotoVariant, Buffer])[] = [];
    for (const [variant, size] of Object.entries(VARIANTS) as [PhotoVariant, number][]) {
      const file = await image()
        .rotate()
        .resize({ width: size, height: size, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      entries.push([variant, file] as const);
    }
    const files = Object.fromEntries(entries) as Record<PhotoVariant, Buffer>;
    const large = await sharp(files.large).metadata();
    return { width: large.width, height: large.height, files };
  } catch {
    throw new PhotoRejectedError("That photo couldn't be processed. Try a different one.");
  }
}
