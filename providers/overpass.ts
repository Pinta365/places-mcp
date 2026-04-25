import { CATEGORY_TO_OSM_TAG, type Coordinates, type Place, type PlaceSearchQuery, type PlacesProvider } from "./types.ts";

const OVERPASS_ENDPOINT = "https://overpass-api.de/api/interpreter";
const OVERPASS_TIMEOUT_S = 25;
const USER_AGENT = "places-mcp/0.1.0 (https://github.com/anthropics/claude-code)";

interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements: OverpassElement[];
}

export class OverpassProvider implements PlacesProvider {
  readonly name = "openstreetmap-overpass";

  async searchPlaces(query: PlaceSearchQuery): Promise<Place[]> {
    const tag = CATEGORY_TO_OSM_TAG[query.category];
    const radiusM = Math.round(query.radiusKm * 1000);
    const { latitude, longitude } = query.center;

    const filter = `["${tag.key}"="${tag.value}"](around:${radiusM},${latitude},${longitude})`;
    const ql = `[out:json][timeout:${OVERPASS_TIMEOUT_S}];
(
  node${filter};
  way${filter};
  relation${filter};
);
out center tags;`;

    const data = await fetchOverpass(ql);

    const places: Place[] = [];
    for (const el of data.elements) {
      const coord = pickCoord(el);
      if (!coord) continue;
      const tags = el.tags ?? {};
      places.push({
        provider: this.name,
        osmType: el.type,
        osmId: el.id,
        category: query.category,
        name: tags.name ?? tags["name:en"] ?? null,
        latitude: coord.lat,
        longitude: coord.lon,
        distanceKm: round2(haversineKm(query.center, { latitude: coord.lat, longitude: coord.lon })),
        website: tags.website ?? tags["contact:website"] ?? tags.url ?? null,
        phone: tags.phone ?? tags["contact:phone"] ?? null,
      });
    }
    places.sort((a, b) => a.distanceKm - b.distanceKm);
    return places;
  }
}

export function haversineKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function pickCoord(el: OverpassElement): { lat: number; lon: number } | null {
  if (typeof el.lat === "number" && typeof el.lon === "number") {
    return { lat: el.lat, lon: el.lon };
  }
  if (el.center) return el.center;
  return null;
}

async function fetchOverpass(ql: string): Promise<OverpassResponse> {
  let res: Response;
  try {
    res = await fetch(OVERPASS_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "accept": "application/json",
        "user-agent": USER_AGENT,
      },
      body: new URLSearchParams({ data: ql }),
    });
  } catch (err) {
    throw new Error(
      `Overpass request failed: could not reach ${OVERPASS_ENDPOINT} (${(err as Error).message})`,
    );
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Overpass request failed: ${res.status} ${res.statusText} - ${body.slice(0, 200)}`,
    );
  }
  return await res.json() as OverpassResponse;
}
