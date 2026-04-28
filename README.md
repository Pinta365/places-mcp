# places-mcp

A Deno-based [Model Context Protocol](https://modelcontextprotocol.io) server that searches OpenStreetMap (via the
[Overpass API](https://overpass-api.de)) for nearby accommodation: motorhome stops, campsites, hotels, and motels.

## Tools

- **`find_location(query, count?)`** — Geocode a place name to coordinates via OpenStreetMap Nominatim. Returns name, country, admin region, lat/lon,
  and OSM ids. Call first whenever the user names a place; `search_places` needs coordinates.
- **`search_places(latitude, longitude, category, radius_km?)`** — Find places near a coordinate. Results are sorted by distance from the search point
  (closest first) and include `distanceKm`, name, latitude, longitude, website, and phone.
  - `category` — one of:
    - **Accommodation:** `motorhome_stop` (Swedish _ställplats_, OSM `tourism=caravan_site` — short-stay motorhome parking, distinct from a full
      campground), `camping` (`tourism=camp_site`), `hotel`, `motel`
    - **Caravan essentials:** `dump_station` (`amenity=sanitary_dump_station`), `drinking_water`, `fuel`, `ev_charger` (OpenChargeMap when `OPENCHARGEMAP_API_KEY` is set, otherwise OSM `amenity=charging_station`)
    - **Daily needs:** `supermarket` (`shop=supermarket`), `restaurant`, `toilets`, `shower`
  - `radius_km` — search radius in km (default `20`, max `100`)

## Requirements

- [Deno 2.x](https://deno.com)

## Run

```bash
deno task start
```

The server speaks MCP over stdio, so nothing visible happens until an MCP client connects.

## Wire into an MCP client

### Claude Desktop / Claude Code

Minimal config (no API key — `ev_charger` falls back to OpenStreetMap):

```json
{
  "mcpServers": {
    "places": {
      "command": "deno",
      "args": [
        "run",
        "--allow-net=overpass-api.de,nominatim.openstreetmap.org,api.openchargemap.io",
        "/absolute/path/to/places-mcp/main.ts"
      ]
    }
  }
}
```

With OpenChargeMap (better `ev_charger` coverage — see below for getting a key):

```json
{
  "mcpServers": {
    "places": {
      "command": "deno",
      "args": [
        "run",
        "--allow-net=overpass-api.de,nominatim.openstreetmap.org,api.openchargemap.io",
        "--allow-env=OPENCHARGEMAP_API_KEY",
        "/absolute/path/to/places-mcp/main.ts"
      ],
      "env": {
        "OPENCHARGEMAP_API_KEY": "your-key-here"
      }
    }
  }
}
```

Restart the client; the `find_location` and `search_places` tools should appear.

## Providers

| Source                                                              | Used for                              |
| ------------------------------------------------------------------- | ------------------------------------- |
| [OpenStreetMap Overpass](https://overpass-api.de)                   | All categories except `ev_charger`    |
| [OpenStreetMap Nominatim](https://nominatim.openstreetmap.org)      | `find_location` (geocoding)           |
| [OpenChargeMap](https://openchargemap.org/site/develop/api)         | `ev_charger` (when API key is set)    |

Each provider implements `PlacesProvider` from `providers/types.ts`. `MultiPlacesProvider` routes per category. To add another (Google Places, park4night, custom datasets, ...): write the provider and register it in `main.ts`.

### Getting an OpenChargeMap API key

1. Register at [openchargemap.org/site/develop/api](https://openchargemap.org/site/develop/api).
2. Set `OPENCHARGEMAP_API_KEY` in your environment (or in the MCP client's `env` config).
3. Without a key, `ev_charger` queries fall back to OpenStreetMap.

## Caching

Responses are cached in-memory; the cache is per-process and resets on restart. Caching speeds up repeated queries and respects the OSM/Nominatim
usage policy.

| Tool            | TTL  | Key                                            |
| --------------- | ---- | ---------------------------------------------- |
| `find_location` | 24 h | lowercased query + count                       |
| `search_places` | 1 h  | category + coord (rounded to ~1.1 km) + radius |

## Permissions

`deno task start` runs with `--allow-net` scoped to `overpass-api.de`, `nominatim.openstreetmap.org`, and `api.openchargemap.io`, and `--allow-env`
scoped to `OPENCHARGEMAP_API_KEY`. The env flag is optional — without it, the server queries the permission state via
`Deno.permissions.querySync` (which doesn't prompt) and silently falls back to OpenStreetMap for `ev_charger`. No filesystem access is granted.

## License

MIT. See [LICENSE](./LICENSE).
