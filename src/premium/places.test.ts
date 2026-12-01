// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlaceSearchError, placeName, searchPlaces, setPlaceLookupForTests } from "./places";
import { snapToGrid } from "./travel-grid";

afterEach(() => {
  setPlaceLookupForTests(undefined);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("snapToGrid", () => {
  it("lands every pin on the ~5 km grid", () => {
    expect(snapToGrid(10.4123, 125.1987)).toEqual({ lat: 10.4, lng: 125.2 });
    expect(snapToGrid(-33.8688, 151.2093)).toEqual({ lat: -33.85, lng: 151.2 });
    // Nearby pins land on the same point, so nudging a pin tells nobody anything new.
    expect(snapToGrid(10.39, 125.21)).toEqual(snapToGrid(10.41, 125.19));
  });

  it("keeps points on the map", () => {
    expect(snapToGrid(89.9, 0).lat).toBe(85);
    expect(snapToGrid(0, 190).lng).toBe(-170);
    expect(snapToGrid(0, -181).lng).toBe(179);
  });
});

describe("searchPlaces", () => {
  it("returns towns and regions, not streets or shops, cleaned and capped", async () => {
    setPlaceLookupForTests(async () => ({
      features: [
        {
          text: "Hinunangan‮",
          place_name: "Hinunangan, Southern Leyte, Philippines",
          place_type: ["municipality"],
          center: [125.198, 10.395],
        },
        { text: "Main St", place_name: "Main St", place_type: ["road"], center: [1, 2] },
        { text: "Cafe", place_name: "Cafe", place_type: ["poi"], center: [1, 2] },
      ],
    }));
    expect(await searchPlaces("Hinunangan")).toEqual([
      {
        label: "Hinunangan",
        detail: "Hinunangan, Southern Leyte, Philippines",
        lat: 10.395,
        lng: 125.198,
      },
    ]);
  });

  it("doesn't search for less than two characters", async () => {
    const lookup = vi.fn();
    setPlaceLookupForTests(lookup);
    expect(await searchPlaces(" a ")).toEqual([]);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("says when search isn't set up, without calling anyone", async () => {
    vi.stubEnv("MAPTILER_SERVER_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_MAPTILER_KEY", "");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(searchPlaces("Sydney")).rejects.toBeInstanceOf(PlaceSearchError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the map's key when there's no separate search key", async () => {
    vi.stubEnv("MAPTILER_SERVER_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_MAPTILER_KEY", "map-key");
    const fetch = vi.fn(async () => Response.json({ features: [] }));
    vi.stubGlobal("fetch", fetch);
    await searchPlaces("Sydney");
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toContain("key=map-key");
  });

  it("never puts the key in an error", async () => {
    vi.stubEnv("MAPTILER_SERVER_KEY", "secret-key-123");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 403 })),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = await searchPlaces("Sydney").catch((e: Error) => e);
    expect(error).toBeInstanceOf(PlaceSearchError);
    expect(String((error as Error).message)).not.toContain("secret-key-123");
  });
});

describe("placeName", () => {
  it("picks the town people know, not the village inside it or the wider region", async () => {
    setPlaceLookupForTests(async () => ({
      features: [
        { text: "Lemon", place_name: "Lemon", place_type: ["locality"], center: [0, 0] },
        { text: "Philippines", place_name: "Philippines", place_type: ["country"], center: [0, 0] },
        { text: "Leyte", place_name: "Leyte", place_type: ["region"], center: [0, 0] },
        {
          text: "Hinunangan",
          place_name: "Hinunangan",
          place_type: ["municipality"],
          center: [0, 0],
        },
      ],
    }));
    expect(await placeName(10.4, 125.2)).toBe("Hinunangan");
  });

  it("uses a smaller place when there's no town", async () => {
    setPlaceLookupForTests(async () => ({
      features: [
        { text: "Queensland", place_name: "Queensland", place_type: ["region"], center: [0, 0] },
        { text: "Mount Isa", place_name: "Mount Isa", place_type: ["locality"], center: [0, 0] },
      ],
    }));
    expect(await placeName(-20.7, 139.5)).toBe("Mount Isa");
  });

  it("gives null when there's nowhere to name, or the lookup fails", async () => {
    setPlaceLookupForTests(async () => ({ features: [] }));
    expect(await placeName(0, -150)).toBeNull();
    setPlaceLookupForTests(async () => {
      throw new Error("down");
    });
    expect(await placeName(0, -150)).toBeNull();
  });
});
