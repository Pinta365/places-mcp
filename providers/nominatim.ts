import type { LocationMatch, LocationProvider } from "./types.ts";

const NOMINATIM_ENDPOINT = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "places-mcp/0.1.0 (https://github.com/anthropics/claude-code)";

interface NominatimResult {
  osm_type?: string;
  osm_id?: number;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  address?: {
    country?: string;
    country_code?: string;
    state?: string;
    region?: string;
    province?: string;
  };
}

export class NominatimProvider implements LocationProvider {
  readonly name = "openstreetmap-nominatim";

  async findLocation(query: string, count: number): Promise<LocationMatch[]> {
    const url = new URL(NOMINATIM_ENDPOINT);
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", String(count));

    let res: Response;
    try {
      res = await fetch(url, {
        headers: {
          "accept": "application/json",
          "user-agent": USER_AGENT,
        },
      });
    } catch (err) {
      throw new Error(
        `Nominatim request failed: could not reach ${NOMINATIM_ENDPOINT} (${(err as Error).message})`,
      );
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `Nominatim request failed: ${res.status} ${res.statusText} - ${body.slice(0, 200)}`,
      );
    }
    const data = await res.json() as NominatimResult[];

    return data.map((r) => {
      const address = r.address ?? {};
      const fallbackName = r.display_name.split(",")[0]?.trim() ?? r.display_name;
      return {
        provider: this.name,
        name: r.name ?? fallbackName,
        displayName: r.display_name,
        country: address.country ?? null,
        countryCode: address.country_code?.toUpperCase() ?? null,
        admin1: address.state ?? address.region ?? address.province ?? null,
        latitude: Number(r.lat),
        longitude: Number(r.lon),
        osmType: r.osm_type ?? null,
        osmId: r.osm_id ?? null,
      };
    });
  }
}
