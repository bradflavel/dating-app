// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  confirmedName,
  PlaceSearchError,
  placeName,
  searchPlaces,
  setPlaceLookupForTests,
} from "./places";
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
  // Both answers below are what MapTiler returned for pins on the preview.
  const f = (type: string, text: string) => ({
    text,
    place_name: text,
    place_type: [type],
    center: [0, 0],
  });

  it("names a pin after the town or city, not the suburb", async () => {
    setPlaceLookupForTests(async () => ({
      features: [
        f("address", "Waterworks Road"),
        f("postal_code", "4059"),
        f("municipality", "Red Hill"),
        f("place", "Brisbane"),
        f("county", "City of Brisbane"),
        f("region", "Queensland"),
        f("country", "Australia"),
      ],
    }));
    expect(await placeName(-27.45, 152.99)).toBe("Brisbane");
  });

  it("uses the nearest village where no town is listed", async () => {
    setPlaceLookupForTests(async () => ({
      features: [
        f("address", "Manalili Street"),
        f("place", "Lemon"),
        f("county", "Southern Leyte"),
        f("region", "Eastern Visayas"),
        f("country", "Philippines"),
      ],
    }));
    expect(await placeName(10.4, 125.2)).toBe("Lemon");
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

describe("confirmedName", () => {
  const hinunangan = {
    features: [
      {
        text: "Hinunangan",
        place_name: "Hinunangan, Southern Leyte, Philippines",
        place_type: ["municipality"],
        center: [125.198, 10.395],
      },
    ],
  };

  it("keeps a searched place's name when it's really near the pin", async () => {
    setPlaceLookupForTests(async () => hinunangan);
    expect(await confirmedName("Hinunangan", { lat: 10.4, lng: 125.2 })).toBe("Hinunangan");
  });

  it("refuses a name that isn't near the pin, or doesn't exist", async () => {
    setPlaceLookupForTests(async () => hinunangan);
    expect(await confirmedName("Hinunangan", { lat: -27.45, lng: 153 })).toBeNull();
    setPlaceLookupForTests(async () => ({ features: [] }));
    expect(await confirmedName("Free money, message me", { lat: 10.4, lng: 125.2 })).toBeNull();
  });
});
