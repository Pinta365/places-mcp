import type { Place, PlaceCategory, PlaceSearchQuery, PlacesProvider } from "../../types.ts";

export class MultiPlacesProvider implements PlacesProvider {
  readonly name = "multi";
  readonly #default: PlacesProvider;
  readonly #routes: Partial<Record<PlaceCategory, PlacesProvider>>;

  constructor(
    defaultProvider: PlacesProvider,
    routes: Partial<Record<PlaceCategory, PlacesProvider>> = {},
  ) {
    this.#default = defaultProvider;
    this.#routes = routes;
  }

  searchPlaces(query: PlaceSearchQuery): Promise<Place[]> {
    const route = this.#routes[query.category] ?? this.#default;
    return route.searchPlaces(query);
  }
}
