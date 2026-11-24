/** Photo rules shared by the browser and the server (ADR 0019). The server enforces them. */

export const MIN_PHOTOS = 1;
export const MAX_PHOTOS = 6;

/**
 * Largest upload the server accepts. Vercel caps function request bodies at 4.5 MB, so
 * the browser shrinks photos before sending (src/photos/prepare.ts).
 */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** Longest side the browser shrinks to before upload. */
export const UPLOAD_MAX_DIMENSION = 2048;

/** Shortest side a photo must have, so profiles aren't tiny or blurry. */
export const MIN_DIMENSION = 400;

/** What the file picker offers. iPhones convert HEIC to JPEG for these types. */
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Sizes stored for each photo. Both are re-encoded, so no original file is ever kept. */
export const VARIANTS = {
  large: 1600,
  thumb: 480,
} as const;
export type PhotoVariant = keyof typeof VARIANTS;
export const PHOTO_VARIANTS = Object.keys(VARIANTS) as PhotoVariant[];
