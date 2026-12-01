# 0039. Travel mode with a map and place search

- **Status:** Accepted. Amends [0029](0029-undo-and-travel-mode.md)
- **Date:** 2026-12-01

## Context

Travel mode ([ADR 0029](0029-undo-and-travel-mode.md)) let Premium members pick from a fixed list of Australian and New Zealand cities. That kept it private and simple, but it can't reach a friend in a small town in the Philippines, or anywhere else off the list. I want people to drop a pin on a map, or search for a place, anywhere in the world.

Two risks come with that:

- **Pinpointing people.** A pin that can go anywhere lets someone move it around a target and watch the distance change, narrowing down where they live. The fixed list prevented that, as do the coarse, offset home locations and fixed distance steps ([ADR 0031](0031-privacy-hardening-after-review.md)).
- **A new third party.** Drawing a map and searching for places needs a mapping service.

## Options considered

**Provider**

1. **OpenStreetMap's own servers.** Their usage policy doesn't allow apps to rely on them.
2. **Google Maps.** The best place search, but it needs a billing account even on its free usage, its terms require Google's search results to be shown on a Google map, and its map is a script loaded from Google, which would weaken the "scripts from this site only" security policy ([ADR 0034](0034-content-security-policy.md)).
3. **Mapbox.** Similar to MapTiler, with stricter terms.
4. **MapTiler, with the Leaflet library.** A free plan with no card. Leaflet is bundled with the app, so MapTiler only ever sends map images and search results.

**Protecting against pinpointing**

1. **No limits.** Unacceptable for a dating app.
2. **Snap pins to a grid, and limit how often they can move.**

## Decision

MapTiler with Leaflet, with snapped pins and a daily limit.

- **Choosing a place:** on the Travel page, search for a town or tap the map to drop a pin, then "Travel here". Still Premium only, and stopping never needs Premium.
- **A grid of about 5 km:** pins snap to the nearest point of a 0.05° grid, and the map shows where the pin will land. The server snaps again, because nothing from the browser is trusted.
- **A daily limit:** the travel pin can move 12 times a day, separate from the 6 home location changes a day, so trying a few places for a trip doesn't stop someone updating where they live. The limit is an extra layer, not the main protection: rounded, offset home locations, the grid and distances shown in steps already make each move a coarse clue. Previews allow 100 of each, because there the limit only gets in the way of testing.
- **The place name comes from the server,** so nobody can put their own words on their card as "Visiting …":
  - **A dropped pin** is named after the town or city at the snapped point: MapTiler's "place" ("Brisbane"), before its "municipality", which can be a suburb ("Red Hill"). Where no town is listed, the nearest village is used. On the preview, a pin in Hinunangan came back as "Lemon", one of its barangays. A point with no named place at all is "a spot on the map".
  - **A place chosen from search** keeps its own name ("Hinunangan"), but only after the server searches for that name again and finds it within 8 km of the snapped pin. The browser's word alone is never used.
- **Searches go through the server:** MapTiler sees this server asking, not the person. The map searches once three letters are typed and the person pauses, remembers answers, and doesn't look up a name just picked. Lookups are limited to 200 an hour, since typing with pauses can send several per search.
- **The browser loads map images from MapTiler directly,** so MapTiler sees the person's IP address and which part of the map they're looking at. The security policy allows images from `api.maptiler.com`, and nothing else from there: no scripts, no connections.
- **One key:** MapTiler's free plan allows one key, so `NEXT_PUBLIC_MAPTILER_KEY` both draws the map and, sent from the server, searches. It's visible in browsers by design. Restricting it to the app's addresses in MapTiler would also block the server's searches, which come from no website, so it's unrestricted. Someone could copy it and use up the free monthly allowance, which would stop the map until the next month but can't cost money (the free plan has no card). On a paid plan, `MAPTILER_SERVER_KEY` can be a separate secret key just for search, and the browser key can then be restricted.
- **Storage:** the existing columns are reused. `travel_city` now holds the place's name, and `travel_location` the snapped point. Migration 0027 turns any old city keys ("sydney") into names ("Sydney"), so current travellers carry on.

## Consequences

- **Travel works anywhere,** which also covers the travel part of "going global" on the roadmap.
- **A new processor:** MapTiler is listed on the Privacy page.
- **Without the keys,** the map has no background and search says it isn't set up, but dropping a pin and travelling still work.
- **Place names depend on MapTiler's data.** A remote point can be named after a wider area, or be "a spot on the map".
- **The rest of ADR 0029 is unchanged:** visibility both ways, "Visiting" labels, and going home as soon as Premium ends.
- **Tests:** snapping, choosing the most local place name, ignoring streets and shops in search, never putting the key in an error, travelling to a snapped point, and the unnamed fallback.
