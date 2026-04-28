import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { OverpassProvider } from "./providers/overpass.ts";
import { NominatimProvider } from "./providers/nominatim.ts";
import { OpenChargeMapProvider } from "./providers/openchargemap.ts";
import { MultiPlacesProvider } from "./providers/multi.ts";
import { CachedLocationProvider, CachedPlacesProvider } from "./providers/cache.ts";
import type { PlaceCategory, PlacesProvider } from "./providers/types.ts";

function readOptionalEnv(name: string): string | undefined {
  const status = Deno.permissions.querySync({ name: "env", variable: name });
  if (status.state !== "granted") return undefined;
  return Deno.env.get(name) || undefined;
}

const overpass = new OverpassProvider();
const ocmKey = readOptionalEnv("OPENCHARGEMAP_API_KEY");
const routes: Partial<Record<PlaceCategory, PlacesProvider>> = {};
if (ocmKey) {
  routes.ev_charger = new OpenChargeMapProvider(ocmKey);
} else {
  console.error(
    "[places-mcp] OpenChargeMap not active — falling back to OpenStreetMap for ev_charger. " +
      "To enable: register at https://openchargemap.org/site/develop/api, then run with " +
      "--allow-env=OPENCHARGEMAP_API_KEY and set the env var.",
  );
}
const places = new CachedPlacesProvider(new MultiPlacesProvider(overpass, routes));
const locations = new CachedLocationProvider(new NominatimProvider());

const server = new McpServer({
  name: "places-mcp",
  version: "0.1.0",
});

const CATEGORY_VALUES = [
  "motorhome_stop",
  "camping",
  "hotel",
  "motel",
  "dump_station",
  "drinking_water",
  "fuel",
  "ev_charger",
  "supermarket",
  "restaurant",
  "toilets",
  "shower",
] as const satisfies readonly PlaceCategory[];

server.registerTool(
  "search_places",
  {
    title: "Search for nearby places",
    description: "Search for places near a coordinate. Most categories come from OpenStreetMap (via Overpass); " +
      "'ev_charger' is served by OpenChargeMap when an API key is configured (much better coverage), " +
      "otherwise it falls back to OpenStreetMap. Results are sorted by distance from the search point " +
      "(closest first). distanceKm is the straight-line great-circle distance, NOT driving distance — " +
      "actual road distance is typically longer, sometimes much longer if there's water, mountains, or " +
      "limited road access in between. Categories: 'motorhome_stop' (Swedish ställplats; short-stay " +
      "motorhome parking with no actual camping allowed, distinct from a full campground), 'camping' " +
      "(camp_site), 'hotel', 'motel', 'dump_station' (sanitary_dump_station), 'drinking_water', 'fuel', " +
      "'ev_charger', 'supermarket', 'restaurant', 'toilets', 'shower'. Returns name, latitude, longitude, " +
      "distanceKm, website, and phone for each match within the given radius.",
    inputSchema: {
      latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees, WGS84"),
      longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees, WGS84"),
      category: z.enum(CATEGORY_VALUES).describe(
        "Type of accommodation to search for",
      ),
      radius_km: z.number().positive().max(100).default(20).describe(
        "Search radius in kilometers (default 20, max 100)",
      ),
    },
  },
  async ({ latitude, longitude, category, radius_km }) => {
    try {
      const results = await places.searchPlaces({
        center: { latitude, longitude },
        category,
        radiusKm: radius_km,
      });
      if (results.length === 0) {
        return {
          content: [{
            type: "text",
            text: `No ${category} found within ${radius_km} km of ${latitude}, ${longitude}.`,
          }],
        };
      }
      return {
        content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        isError: true,
        content: [{ type: "text", text: `search_places failed: ${message}` }],
      };
    }
  },
);

server.registerTool(
  "find_location",
  {
    title: "Find a location by name",
    description: "Geocode a place name to coordinates using OpenStreetMap (Nominatim). Returns up to N matches " +
      "with name, country, admin region, and OSM ids. Call this first whenever the user names a " +
      "place (e.g. 'Åhus', 'Yosemite Valley'); search_places requires coordinates.",
    inputSchema: {
      query: z.string().min(1).describe(
        "Place name to search for, e.g. 'Åhus' or 'Yosemite'",
      ),
      count: z.number().int().min(1).max(20).default(5).describe(
        "Maximum number of matches to return",
      ),
    },
  },
  async ({ query, count }) => {
    try {
      const matches = await locations.findLocation(query, count);
      if (matches.length === 0) {
        return {
          content: [{ type: "text", text: `No matches for "${query}".` }],
        };
      }
      return {
        content: [{ type: "text", text: JSON.stringify(matches, null, 2) }],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        isError: true,
        content: [{ type: "text", text: `find_location failed: ${message}` }],
      };
    }
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("[places-mcp] connected on stdio");
