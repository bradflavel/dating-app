import { MAX_UPLOAD_BYTES, UPLOAD_MAX_DIMENSION } from "./limits";

/**
 * Shrinks a photo in the browser before upload (ADR 0019): phone photos are often 3–8 MB,
 * but Vercel accepts at most 4.5 MB per request, and smaller uploads are faster on mobile
 * data. Re-drawing the image also drops its metadata, though the server strips it again
 * regardless, because nothing from the browser is trusted.
 *
 * If the browser can't decode the file, the original is sent and the server decides.
 */
export async function prepareForUpload(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, UPLOAD_MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    if (blob && blob.size <= MAX_UPLOAD_BYTES) return blob;
  } catch {
    // Fall through to sending the original.
  }
  return file;
}
