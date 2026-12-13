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
    expect(snapToGrid(-43.8037, 172.9682)).toEqual({ lat: -43.8, lng: 172.95 });
    expect(snapToGrid(-33.8688, 151.2093)).toEqual({ lat: -33.85, lng: 151.2 });
    // Nearby pins land on the same point, so nudging a pin tells nobody anything new.
    expect(snapToGrid(-43.79, 172.96)).toEqual(snapToGrid(-43.81, 172.94));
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
          text: "Akaroa‮",
          place_name: "Akaroa, Canterbury, New Zealand",
          place_type: ["municipality"],
          center: [172.968, -43.804],
        },
        { text: "Main St", place_name: "Main St", place_type: ["road"], center: [1, 2] },
        { text: "Cafe", place_name: "Cafe", place_type: ["poi"], center: [1, 2] },
      ],
    }));
    expect(await searchPlaces("Akaroa")).toEqual([
      {
        label: "Akaroa",
        detail: "Akaroa, Canterbury, New Zealand",
        lat: -43.804,
        lng: 172.968,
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
  // Shaped like MapTiler's answers for real pins.
  const f = (type: string, text: string) => ({
    text,
    place_name: text,
    place_type: [type],
    center: [0, 0],
  });

  it("names a pin after the town or city, not the suburb", async () => {
    setPlaceLookupForTests(async () => ({
      features: [
        f("address", "Brunswick Street"),
        f("postal_code", "3065"),
        f("municipality", "Fitzroy"),
        f("place", "Melbourne"),
        f("county", "City of Yarra"),
        f("region", "Victoria"),
        f("country", "Australia"),
      ],
    }));
    expect(await placeName(-37.8, 144.98)).toBe("Melbourne");
  });

  it("uses the nearest village where no town is listed", async () => {
    setPlaceLookupForTests(async () => ({
      features: [
        f("address", "Main Road"),
        f("place", "Duvauchelle"),
        f("county", "Christchurch City"),
        f("region", "Canterbury"),
        f("country", "New Zealand"),
      ],
    }));
    expect(await placeName(-43.8, 172.95)).toBe("Duvauchelle");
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
  const akaroa = {
    features: [
      {
        text: "Akaroa",
        place_name: "Akaroa, Canterbury, New Zealand",
        place_type: ["municipality"],
        center: [172.968, -43.804],
      },
    ],
  };

  it("keeps a searched place's name when it's really near the pin", async () => {
    setPlaceLookupForTests(async () => akaroa);
    expect(await confirmedName("Akaroa", { lat: -43.8, lng: 172.95 })).toBe("Akaroa");
  });

  it("refuses a name that isn't near the pin, or doesn't exist", async () => {
    setPlaceLookupForTests(async () => akaroa);
    expect(await confirmedName("Akaroa", { lat: -33.85, lng: 151.2 })).toBeNull();
    setPlaceLookupForTests(async () => ({ features: [] }));
    expect(await confirmedName("Free money, message me", { lat: -43.8, lng: 172.95 })).toBeNull();
  });
});
