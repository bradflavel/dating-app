"use client";
import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap, Marker } from "leaflet";
import { useEffect, useRef, useState, useTransition } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import { endTravel, findTravelPlaces, travelTo } from "@/premium/actions";
import type { Place } from "@/premium/places";
import { snapToGrid, TRAVEL_CHANGES_PER_DAY } from "@/premium/travel-grid";

type Point = { lat: number; lng: number };

/** Letters typed before searching. */
const MIN_SEARCH = 3;

/** Built into the app at build time. Without it the map has no background, but still works. */
const MAP_KEY = process.env.NEXT_PUBLIC_MAPTILER_KEY;

const ATTRIBUTION =
  '<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener">&copy; MapTiler</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">&copy; OpenStreetMap contributors</a>';

const PIN = `<svg width="32" height="40" viewBox="0 0 32 40" aria-hidden="true"><path d="M16 0C7.2 0 0 7 0 15.7 0 27.5 16 40 16 40s16-12.5 16-24.3C32 7 24.8 0 16 0Z" fill="#e11d48"/><circle cx="16" cy="15.5" r="6" fill="#fff"/></svg>`;

/**
 * Travel mode's map (ADR 0039): search for a place or tap the map to drop a pin, then
 * travel there. Pins land on the ~5 km travel grid, shown as they're dropped. The place's
 * name comes from the server once travel starts.
 */
export function TravelMap({
  travelling,
  home,
}: {
  /** Where they're travelling now, or null when at home. */
  travelling: { label: string; lat: number; lng: number } | null;
  /** Their own rounded home location, to start the map there. */
  home: Point | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const [pin, setPin] = useState<Point | null>(travelling);
  // The place picked from search, if any. The server only uses its name once it has checked
  // the place really is near the pin.
  const [chosen, setChosen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [searching, startSearch] = useTransition();

  // Leaflet needs the browser, so it's loaded once the page is showing.
  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !box.current || map.current) return;
      const start = travelling ?? home;
      const m = L.map(box.current, { worldCopyJump: true }).setView(
        start ? [start.lat, start.lng] : [10, 140],
        start ? (travelling ? 10 : 6) : 2,
      );
      if (MAP_KEY) {
        L.tileLayer(`https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${MAP_KEY}`, {
          tileSize: 512,
          zoomOffset: -1,
          minZoom: 1,
          maxZoom: 13,
          attribution: ATTRIBUTION,
        }).addTo(m);
      }
      m.on("click", (e) => setPin(snapToGrid(e.latlng.lat, e.latlng.lng)));
      map.current = m;
      // Draws the pin if one was set before the map loaded.
      setPin((p) => (p ? { ...p } : p));
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
    // The map is created once; later changes move the pin, not the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keeps the pin on the map in step with the chosen point.
  useEffect(() => {
    const m = map.current;
    if (!m || !pin) return;
    void import("leaflet").then((L) => {
      if (!marker.current) {
        marker.current = L.marker([pin.lat, pin.lng], {
          draggable: true,
          keyboard: false,
          icon: L.divIcon({ className: "", html: PIN, iconSize: [32, 40], iconAnchor: [16, 40] }),
        }).addTo(m);
        marker.current.on("dragend", () => {
          const at = marker.current!.getLatLng();
          setPin(snapToGrid(at.lat, at.lng));
        });
      } else {
        marker.current.setLatLng([pin.lat, pin.lng]);
      }
    });
  }, [pin]);

  // Search as they type, once they pause. Each lookup counts towards a limit and MapTiler's
  // monthly allowance, so answers are remembered, and a name just picked isn't looked up again.
  const answers = useRef(new Map<string, Place[]>());
  useEffect(() => {
    const q = query.trim();
    if (q.length < MIN_SEARCH || q === chosen) return;
    const known = answers.current.get(q.toLowerCase());
    if (known) {
      setPlaces(known);
      return;
    }
    const timer = setTimeout(() => {
      startSearch(async () => {
        const result = await findTravelPlaces(q);
        setError(result.error ?? null);
        if (result.places) answers.current.set(q.toLowerCase(), result.places);
        setPlaces(result.places ?? []);
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [query, chosen]);

  function choose(place: Place) {
    const point = snapToGrid(place.lat, place.lng);
    setPin(point);
    setChosen(place.label);
    setPlaces([]);
    setQuery(place.label);
    map.current?.setView([point.lat, point.lng], 10);
  }

  const moved = pin && (!travelling || pin.lat !== travelling.lat || pin.lng !== travelling.lng);

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <label htmlFor="travel-search" className="sr-only">
          Search for a place
        </label>
        <input
          id="travel-search"
          type="search"
          autoComplete="off"
          placeholder="Search for a town or city"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (e.target.value.trim().length < MIN_SEARCH) setPlaces([]);
          }}
          className="bg-surface text-fg text-body-m border-border focus:border-border-brand w-full rounded-full border px-5 py-3 outline-none"
        />
        {places.length > 0 && (
          <ul className="bg-surface border-border absolute inset-x-0 top-full z-[1000] mt-1 overflow-hidden rounded-xl border shadow-lg">
            {places.map((p) => (
              <li key={`${p.lat},${p.lng},${p.detail}`}>
                <button
                  type="button"
                  onClick={() => choose(p)}
                  className="hover:bg-subtle flex w-full flex-col px-4 py-2.5 text-left"
                >
                  <span className="text-fg text-base font-semibold">{p.label}</span>
                  <span className="text-body-s text-fg-muted">{p.detail}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {searching && places.length === 0 && (
          <p className="text-body-s text-fg-muted mt-1 px-2">Searching…</p>
        )}
      </div>

      <div
        ref={box}
        role="application"
        aria-label="Map. Tap to drop a pin where you're travelling."
        className="bg-muted border-border z-0 h-80 w-full overflow-hidden rounded-xl border"
      />
      <p className="text-body-s text-fg-muted flex items-center gap-2">
        Tap the map or drag the pin.
        <InfoTip id="travel-grid-tip" label="Why the pin jumps">
          Pins land on a grid about 5 km apart, so nobody can use travel mode to pin down where
          someone lives. You can move it {TRAVEL_CHANGES_PER_DAY} times a day.
        </InfoTip>
      </p>

      {error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={!moved || pending}
        onClick={() =>
          pin &&
          startTransition(async () => {
            const result = await travelTo(pin, chosen ?? undefined);
            setError(result.error ?? null);
          })
        }
        className="bg-premium text-on-premium rounded-full px-6 py-3.5 text-base font-semibold disabled:opacity-50"
      >
        {pending ? "Working…" : travelling ? "Travel here instead" : "Travel here"}
      </button>
      {travelling && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await endTravel();
              setError(result.error ?? null);
              setPin(null);
              marker.current?.remove();
              marker.current = null;
            })
          }
          className="border-border-strong text-fg bg-surface rounded-full border px-6 py-3 text-base font-semibold disabled:opacity-60"
        >
          Go home: search where you live
        </button>
      )}
    </div>
  );
}
