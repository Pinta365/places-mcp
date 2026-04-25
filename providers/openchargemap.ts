import { haversineKm, round2 } from "./geo.ts";
import {
  type Coordinates,
  type Place,
  type PlaceSearchQuery,
  type PlacesProvider,
} from "./types.ts";

const OCM_ENDPOINT = "https://api.openchargemap.io/v3/poi";
const USER_AGENT = "places-mcp/0.1.0 (https://github.com/anthropics/claude-code)";

interface OcmAddressInfo {
  Title?: string;
  Latitude?: number;
  Longitude?: number;
  ContactTelephone1?: string | null;
  RelatedURL?: string | null;
}

interface OcmOperatorInfo {
  Title?: string;
}

interface OcmPoi {
  ID: number;
  AddressInfo?: OcmAddressInfo;
  OperatorInfo?: OcmOperatorInfo | null;
}

export class OpenChargeMapProvider implements PlacesProvider {
  readonly name = "openchargemap";
  readonly #apiKey: string;

  constructor(apiKey: string) {
    if (!apiKey) {
      throw new Error(
        "OpenChargeMapProvider requires an API key. Register at https://openchargemap.org/site/develop/api and set OPENCHARGEMAP_API_KEY.",
      );
    }
    this.#apiKey = apiKey;
  }

  async searchPlaces(query: PlaceSearchQuery): Promise<Place[]> {
    if (query.category !== "ev_charger") {
      return [];
    }

    const url = new URL(OCM_ENDPOINT);
    url.searchParams.set("output", "json");
    url.searchParams.set("latitude", String(query.center.latitude));
    url.searchParams.set("longitude", String(query.center.longitude));
    url.searchParams.set("distance", String(query.radiusKm));
    url.searchParams.set("distanceunit", "KM");
    url.searchParams.set("maxresults", "200");

    let res: Response;
    try {
      res = await fetch(url, {
        headers: {
          "accept": "application/json",
          "user-agent": USER_AGENT,
          "x-api-key": this.#apiKey,
        },
      });
    } catch (err) {
      throw new Error(
        `OpenChargeMap request failed: could not reach ${OCM_ENDPOINT} (${(err as Error).message})`,
      );
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `OpenChargeMap request failed: ${res.status} ${res.statusText} - ${body.slice(0, 200)}`,
      );
    }

    const data = await res.json() as OcmPoi[];

    const places: Place[] = [];
    for (const poi of data) {
      const addr = poi.AddressInfo;
      if (!addr || typeof addr.Latitude !== "number" || typeof addr.Longitude !== "number") {
        continue;
      }
      const coord: Coordinates = { latitude: addr.Latitude, longitude: addr.Longitude };
      places.push({
        provider: this.name,
        externalId: `openchargemap:${poi.ID}`,
        category: "ev_charger",
        name: addr.Title ?? poi.OperatorInfo?.Title ?? null,
        latitude: coord.latitude,
        longitude: coord.longitude,
        distanceKm: round2(haversineKm(query.center, coord)),
        website: addr.RelatedURL ?? null,
        phone: addr.ContactTelephone1 ?? null,
      });
    }
    places.sort((a, b) => a.distanceKm - b.distanceKm);
    return places;
  }
}

