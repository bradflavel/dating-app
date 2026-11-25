// @vitest-environment node
import { describe, expect, it } from "vitest";
import { memoryStorage, PREVIEW_PREFIX, previewSafe } from "./storage";

const text = async (file: { body: ReadableStream<Uint8Array> } | null) =>
  file ? new Response(file.body).text() : null;

describe("previewSafe", () => {
  it("reads production's files but never changes or deletes them", async () => {
    const shared = memoryStorage();
    await shared.put("photos/a/large.webp", Buffer.from("production"), "image/webp");
    const preview = previewSafe(shared);

    expect(await text(await preview.get("photos/a/large.webp"))).toBe("production");

    await preview.delete(["photos/a/large.webp"]);
    expect(shared.files.has("photos/a/large.webp")).toBe(true);

    await preview.put("photos/b/large.webp", Buffer.from("preview"), "image/webp");
    expect([...shared.files.keys()]).toContain(`${PREVIEW_PREFIX}photos/b/large.webp`);
    expect(shared.files.has("photos/b/large.webp")).toBe(false);
    expect(await text(await preview.get("photos/b/large.webp"))).toBe("preview");

    await preview.delete(["photos/b/large.webp"]);
    expect(await preview.get("photos/b/large.webp")).toBeNull();
  });

  it("prefers the preview's own copy when both exist", async () => {
    const shared = memoryStorage();
    await shared.put("photos/c/thumb.webp", Buffer.from("production"), "image/webp");
    await shared.put(`${PREVIEW_PREFIX}photos/c/thumb.webp`, Buffer.from("preview"), "image/webp");
    expect(await text(await previewSafe(shared).get("photos/c/thumb.webp"))).toBe("preview");
  });
});
