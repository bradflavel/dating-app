// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES } from "./limits";
import { PhotoRejectedError, processPhoto } from "./process";

const solid = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 200, g: 80, b: 90 } } });

describe("processPhoto", () => {
  it("strips metadata, including GPS coordinates, from what it stores", async () => {
    const withGps = await solid(1200, 900)
      .withExif({
        IFD0: { Make: "PhoneCo", Copyright: "Me" },
        IFD3: { GPSLatitudeRef: "S", GPSLatitude: "45/1 52/1 4359/100" },
      })
      .jpeg()
      .toBuffer();
    expect((await sharp(withGps).metadata()).exif).toBeDefined();

    const { files } = await processPhoto(withGps);
    for (const file of Object.values(files)) {
      const meta = await sharp(file).metadata();
      expect(meta.format).toBe("webp");
      expect(meta.exif).toBeUndefined();
      expect(meta.xmp).toBeUndefined();
      expect(meta.icc).toBeUndefined();
      expect(file.includes(Buffer.from("PhoneCo"))).toBe(false);
    }
  });

  it("shrinks to the stored sizes without enlarging", async () => {
    const big = await solid(4000, 3000).png().toBuffer();
    const result = await processPhoto(big);
    expect([result.width, result.height]).toEqual([1600, 1200]);
    const thumb = await sharp(result.files.thumb).metadata();
    expect([thumb.width, thumb.height]).toEqual([480, 360]);

    const small = await processPhoto(await solid(600, 500).webp().toBuffer());
    expect([small.width, small.height]).toEqual([600, 500]);
  });

  it("applies the phone's orientation so portrait photos stay upright", async () => {
    // Stored landscape, but flagged "rotate 90°", as phones do for portrait shots.
    const sideways = await solid(1000, 800).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const result = await processPhoto(sideways);
    expect([result.width, result.height]).toEqual([800, 1000]);
  });

  it.each([
    ["an empty file", Buffer.alloc(0)],
    ["text pretending to be a photo", Buffer.from("definitely a jpeg")],
    ["an SVG", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"/>')],
  ])("rejects %s", async (_, input) => {
    await expect(processPhoto(input)).rejects.toBeInstanceOf(PhotoRejectedError);
  });

  it("rejects GIFs", async () => {
    const gif = await solid(800, 800).gif().toBuffer();
    await expect(processPhoto(gif)).rejects.toThrow(/JPEG, PNG or WebP/);
  });

  it("rejects photos that are too small", async () => {
    const tiny = await solid(800, 300).jpeg().toBuffer();
    await expect(processPhoto(tiny)).rejects.toThrow(/too small/);
  });

  it("rejects files over the upload limit before decoding them", async () => {
    await expect(processPhoto(Buffer.alloc(MAX_UPLOAD_BYTES + 1))).rejects.toThrow(/too large/);
  });

  it("rejects truncated files", async () => {
    const jpeg = await solid(1200, 900).jpeg().toBuffer();
    await expect(processPhoto(jpeg.subarray(0, jpeg.length / 2))).rejects.toBeInstanceOf(
      PhotoRejectedError,
    );
  });
});
