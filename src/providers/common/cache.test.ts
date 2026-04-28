import { assertEquals, assertStrictEquals } from "@std/assert";
import { CachedLocationProvider, CachedPlacesProvider, TtlCache } from "./cache.ts";
import type { LocationMatch, LocationProvider, Place, PlaceSearchQuery, PlacesProvider } from "../../types.ts";

Deno.test("TtlCache returns undefined for missing key", () => {
  const cache = new TtlCache<string>();
  assertEquals(cache.get("missing"), undefined);
});

Deno.test("TtlCache returns set value", () => {
  const cache = new TtlCache<string>();
  cache.set("k", "v", 60_000);
  assertEquals(cache.get("k"), "v");
});

Deno.test("TtlCache returns undefined after expiry", () => {
  const cache = new TtlCache<string>();
  cache.set("k", "v", -1);
  assertEquals(cache.get("k"), undefined);
});

class FakePlacesProvider implements PlacesProvider {
  readonly name = "fake-places";
  calls = 0;
  searchPlaces(_q: PlaceSearchQuery): Promise<Place[]> {
    this.calls++;
    return Promise.resolve([]);
  }
}

class FakeLocationProvider implements LocationProvider {
  readonly name = "fake-locations";
  calls = 0;
  findLocation(_q: string, _c: number): Promise<LocationMatch[]> {
    this.calls++;
    return Promise.resolve([]);
  }
}

function placeQuery(overrides: Partial<PlaceSearchQuery> = {}): PlaceSearchQuery {
  return {
    center: { latitude: 55.91667, longitude: 14.28333 },
    category: "motorhome_stop",
    radiusKm: 20,
    ...overrides,
  };
}

Deno.test("CachedPlacesProvider hits cache on identical query", async () => {
  const inner = new FakePlacesProvider();
  const cached = new CachedPlacesProvider(inner);
  await cached.searchPlaces(placeQuery());
  await cached.searchPlaces(placeQuery());
  assertStrictEquals(inner.calls, 1);
});

Deno.test("CachedPlacesProvider keys by category", async () => {
  const inner = new FakePlacesProvider();
  const cached = new CachedPlacesProvider(inner);
  await cached.searchPlaces(placeQuery({ category: "motorhome_stop" }));
  await cached.searchPlaces(placeQuery({ category: "camping" }));
  assertStrictEquals(inner.calls, 2);
});

Deno.test("CachedPlacesProvider keys by radius", async () => {
  const inner = new FakePlacesProvider();
  const cached = new CachedPlacesProvider(inner);
  await cached.searchPlaces(placeQuery({ radiusKm: 10 }));
  await cached.searchPlaces(placeQuery({ radiusKm: 20 }));
  assertStrictEquals(inner.calls, 2);
});

Deno.test("CachedPlacesProvider rounds coordinates to ~1.1 km for the cache key", async () => {
  const inner = new FakePlacesProvider();
  const cached = new CachedPlacesProvider(inner);
  await cached.searchPlaces(placeQuery({ center: { latitude: 55.9100, longitude: 14.2800 } }));
  await cached.searchPlaces(placeQuery({ center: { latitude: 55.9101, longitude: 14.2801 } }));
  assertStrictEquals(inner.calls, 1);
});

Deno.test("CachedLocationProvider hits cache on identical query", async () => {
  const inner = new FakeLocationProvider();
  const cached = new CachedLocationProvider(inner);
  await cached.findLocation("Åhus", 5);
  await cached.findLocation("Åhus", 5);
  assertStrictEquals(inner.calls, 1);
});

Deno.test("CachedLocationProvider lowercases and trims the query for the cache key", async () => {
  const inner = new FakeLocationProvider();
  const cached = new CachedLocationProvider(inner);
  await cached.findLocation("Åhus", 5);
  await cached.findLocation("  åhus  ", 5);
  assertStrictEquals(inner.calls, 1);
});

Deno.test("CachedLocationProvider keys by count", async () => {
  const inner = new FakeLocationProvider();
  const cached = new CachedLocationProvider(inner);
  await cached.findLocation("Åhus", 5);
  await cached.findLocation("Åhus", 10);
  assertStrictEquals(inner.calls, 2);
});
