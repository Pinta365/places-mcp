export interface Coordinates {
  latitude: number;
  longitude: number;
}

export type PlaceCategory =
  | "motorhome_stop"
  | "camping"
  | "hotel"
  | "motel"
  | "dump_station"
  | "drinking_water"
  | "fuel"
  | "ev_charger"
  | "supermarket"
  | "restaurant"
  | "toilets"
  | "shower";

export const CATEGORY_TO_OSM_TAG: Record<PlaceCategory, { key: string; value: string }> = {
  "motorhome_stop": { key: "tourism", value: "caravan_site" },
  "camping": { key: "tourism", value: "camp_site" },
  "hotel": { key: "tourism", value: "hotel" },
  "motel": { key: "tourism", value: "motel" },
  "dump_station": { key: "amenity", value: "sanitary_dump_station" },
  "drinking_water": { key: "amenity", value: "drinking_water" },
  "fuel": { key: "amenity", value: "fuel" },
  "ev_charger": { key: "amenity", value: "charging_station" },
  "supermarket": { key: "shop", value: "supermarket" },
  "restaurant": { key: "amenity", value: "restaurant" },
  "toilets": { key: "amenity", value: "toilets" },
  "shower": { key: "amenity", value: "shower" },
};

export interface Place {
  provider: string;
  osmType: "node" | "way" | "relation";
  osmId: number;
  category: PlaceCategory;
  name: string | null;
  latitude: number;
  longitude: number;
  distanceKm: number;
  website: string | null;
  phone: string | null;
}

export interface PlaceSearchQuery {
  center: Coordinates;
  category: PlaceCategory;
  radiusKm: number;
}

export interface PlacesProvider {
  readonly name: string;
  searchPlaces(query: PlaceSearchQuery): Promise<Place[]>;
}

export interface LocationMatch {
  provider: string;
  name: string;
  displayName: string;
  country: string | null;
  countryCode: string | null;
  admin1: string | null;
  latitude: number;
  longitude: number;
  osmType: string | null;
  osmId: number | null;
}

export interface LocationProvider {
  readonly name: string;
  findLocation(query: string, count: number): Promise<LocationMatch[]>;
}
