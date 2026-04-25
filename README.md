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
    - **Caravan essentials:** `dump_station` (`amenity=sanitary_dump_station`), `drinking_water`, `fuel`, `ev_charger` (`amenity=charging_station`)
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

Add to your MCP server config:

```json
{
  "mcpServers": {
    "places": {
      "command": "deno",
      "args": [
        "run",
        "--allow-net=overpass-api.de,nominatim.openstreetmap.org",
        "/absolute/path/to/places-mcp/main.ts"
      ]
    }
  }
}
```

Restart the client; the `find_location` and `search_places` tools should appear.

## Providers

The server is structured so additional place providers (Google Places, Foursquare, custom datasets, ...) can be added alongside the OpenStreetMap one.
Each provider implements `PlacesProvider` from `providers/types.ts`.

## Caching

Responses are cached in-memory; the cache is per-process and resets on restart. Caching speeds up repeated queries and respects the OSM/Nominatim
usage policy.

| Tool            | TTL  | Key                                            |
| --------------- | ---- | ---------------------------------------------- |
| `find_location` | 24 h | lowercased query + count                       |
| `search_places` | 1 h  | category + coord (rounded to ~1.1 km) + radius |

## Permissions

`deno task start` runs with `--allow-net` scoped to `overpass-api.de` and `nominatim.openstreetmap.org`. No filesystem or environment access is
granted.

## License

MIT. See [LICENSE](./LICENSE).
