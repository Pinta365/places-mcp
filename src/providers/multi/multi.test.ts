import { assertEquals, assertStrictEquals } from "@std/assert";
import { MultiPlacesProvider } from "./index.ts";
import type { Place, PlaceSearchQuery, PlacesProvider } from "../../types.ts";

class StubProvider implements PlacesProvider {
  readonly name: string;
  calls: PlaceSearchQuery[] = [];
  constructor(name: string) {
    this.name = name;
  }
  searchPlaces(query: PlaceSearchQuery): Promise<Place[]> {
    this.calls.push(query);
    return Promise.resolve([]);
  }
}

const center = { latitude: 0, longitude: 0 };

Deno.test("MultiPlacesProvider routes overridden category to its provider", async () => {
  const fallback = new StubProvider("fallback");
  const ocm = new StubProvider("ocm");
  const multi = new MultiPlacesProvider(fallback, { ev_charger: ocm });
  await multi.searchPlaces({ center, category: "ev_charger", radiusKm: 10 });
  assertStrictEquals(ocm.calls.length, 1);
  assertStrictEquals(fallback.calls.length, 0);
});

Deno.test("MultiPlacesProvider falls back to default for unrouted category", async () => {
  const fallback = new StubProvider("fallback");
  const ocm = new StubProvider("ocm");
  const multi = new MultiPlacesProvider(fallback, { ev_charger: ocm });
  await multi.searchPlaces({ center, category: "camping", radiusKm: 10 });
  assertStrictEquals(fallback.calls.length, 1);
  assertStrictEquals(ocm.calls.length, 0);
});

Deno.test("MultiPlacesProvider with no routes always uses default", async () => {
  const fallback = new StubProvider("fallback");
  const multi = new MultiPlacesProvider(fallback);
  await multi.searchPlaces({ center, category: "ev_charger", radiusKm: 10 });
  await multi.searchPlaces({ center, category: "hotel", radiusKm: 10 });
  assertStrictEquals(fallback.calls.length, 2);
});

Deno.test("MultiPlacesProvider passes the query through unchanged", async () => {
  const fallback = new StubProvider("fallback");
  const multi = new MultiPlacesProvider(fallback);
  const query: PlaceSearchQuery = { center: { latitude: 1, longitude: 2 }, category: "hotel", radiusKm: 7 };
  await multi.searchPlaces(query);
  assertEquals(fallback.calls[0], query);
});
