import type { LocationMatch, LocationProvider, Place, PlaceSearchQuery, PlacesProvider } from "../../types.ts";

const PLACES_TTL_MS = 60 * 60 * 1000;
const LOCATION_TTL_MS = 24 * 60 * 60 * 1000;

const COORD_PRECISION = 2;

interface CacheEntry<V> {
  value: V;
  expiresAt: number;
}

export class TtlCache<V> {
  readonly #entries = new Map<string, CacheEntry<V>>();

  get(key: string): V | undefined {
    const entry = this.#entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt < Date.now()) {
      this.#entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: V, ttlMs: number): void {
    this.#entries.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}

function roundCoord(n: number): number {
  const factor = 10 ** COORD_PRECISION;
  return Math.round(n * factor) / factor;
}

function searchKey(q: PlaceSearchQuery): string {
  const lat = roundCoord(q.center.latitude);
  const lon = roundCoord(q.center.longitude);
  return `${q.category}|${lat},${lon}|${q.radiusKm}`;
}

export class CachedPlacesProvider implements PlacesProvider {
  readonly #inner: PlacesProvider;
  readonly #places = new TtlCache<Place[]>();

  constructor(inner: PlacesProvider) {
    this.#inner = inner;
  }

  get name(): string {
    return this.#inner.name;
  }

  async searchPlaces(query: PlaceSearchQuery): Promise<Place[]> {
    const key = searchKey(query);
    const hit = this.#places.get(key);
    if (hit) return hit;
    const value = await this.#inner.searchPlaces(query);
    this.#places.set(key, value, PLACES_TTL_MS);
    return value;
  }
}

export class CachedLocationProvider implements LocationProvider {
  readonly #inner: LocationProvider;
  readonly #locations = new TtlCache<LocationMatch[]>();

  constructor(inner: LocationProvider) {
    this.#inner = inner;
  }

  get name(): string {
    return this.#inner.name;
  }

  async findLocation(query: string, count: number): Promise<LocationMatch[]> {
    const key = `${query.trim().toLowerCase()}|${count}`;
    const hit = this.#locations.get(key);
    if (hit) return hit;
    const value = await this.#inner.findLocation(query, count);
    this.#locations.set(key, value, LOCATION_TTL_MS);
    return value;
  }
}
