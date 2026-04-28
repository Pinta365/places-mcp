import { assert, assertEquals, assertRejects } from "@std/assert";
import { haversineKm } from "../common/geo.ts";
import { OverpassProvider } from "./index.ts";

// haversineKm returns the great-circle (straight-line, "as the crow flies") distance between
// two coordinates, NOT driving distance. The expected values below reflect that — e.g. Stockholm
// to Åhus is ~441 km great-circle but ~600 km by road.

Deno.test("haversineKm: same point is zero", () => {
  const d = haversineKm(
    { latitude: 55.91667, longitude: 14.28333 },
    { latitude: 55.91667, longitude: 14.28333 },
  );
  assertEquals(d, 0);
});

Deno.test("haversineKm: 1° of latitude is ~111 km", () => {
  const d = haversineKm(
    { latitude: 0, longitude: 0 },
    { latitude: 1, longitude: 0 },
  );
  // Mean meridional km/° is ~111.2; allow 0.5 km tolerance.
  assert(Math.abs(d - 111.2) < 0.5, `expected ~111.2 km, got ${d}`);
});

Deno.test("haversineKm: Stockholm to Åhus is ~441 km", () => {
  const d = haversineKm(
    { latitude: 59.3293, longitude: 18.0686 },
    { latitude: 55.91667, longitude: 14.28333 },
  );
  assert(Math.abs(d - 441) < 5, `expected ~441 km, got ${d}`);
});

interface FetchCall {
  url: string;
  init?: RequestInit;
}

function mockFetch(response: unknown, status = 200): { calls: FetchCall[]; restore: () => void } {
  const calls: FetchCall[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return Promise.resolve(
      new Response(JSON.stringify(response), {
        status,
        headers: { "content-type": "application/json" },
      }),
    );
  };
  return {
    calls,
    restore: () => {
      globalThis.fetch = original;
    },
  };
}

Deno.test("OverpassProvider sorts by distance ascending", async () => {
  const center = { latitude: 55.91667, longitude: 14.28333 };
  const m = mockFetch({
    elements: [
      { type: "node", id: 1, lat: 56.0, lon: 14.5, tags: { name: "far" } },
      { type: "node", id: 2, lat: 55.92, lon: 14.29, tags: { name: "near" } },
      { type: "node", id: 3, lat: 55.95, lon: 14.35, tags: { name: "mid" } },
    ],
  });
  try {
    const places = await new OverpassProvider().searchPlaces({
      center,
      category: "camping",
      radiusKm: 20,
    });
    assertEquals(places.map((p) => p.name), ["near", "mid", "far"]);
    assert(places[0].distanceKm < places[1].distanceKm);
    assert(places[1].distanceKm < places[2].distanceKm);
  } finally {
    m.restore();
  }
});

Deno.test("OverpassProvider falls back to center coord for ways/relations", async () => {
  const m = mockFetch({
    elements: [
      { type: "way", id: 10, center: { lat: 55.9, lon: 14.3 }, tags: { name: "way-place" } },
      { type: "relation", id: 11, center: { lat: 55.95, lon: 14.35 }, tags: { name: "rel-place" } },
    ],
  });
  try {
    const places = await new OverpassProvider().searchPlaces({
      center: { latitude: 55.91667, longitude: 14.28333 },
      category: "camping",
      radiusKm: 20,
    });
    assertEquals(places.length, 2);
    assertEquals(places[0].externalId, "way:10");
    assertEquals(places[0].latitude, 55.9);
    assertEquals(places[1].externalId, "relation:11");
  } finally {
    m.restore();
  }
});

Deno.test("OverpassProvider drops elements without coordinates", async () => {
  const m = mockFetch({
    elements: [
      { type: "node", id: 1, lat: 55.9, lon: 14.3, tags: { name: "ok" } },
      { type: "way", id: 2, tags: { name: "no-center" } },
    ],
  });
  try {
    const places = await new OverpassProvider().searchPlaces({
      center: { latitude: 55.91667, longitude: 14.28333 },
      category: "camping",
      radiusKm: 20,
    });
    assertEquals(places.length, 1);
    assertEquals(places[0].name, "ok");
  } finally {
    m.restore();
  }
});

Deno.test("OverpassProvider extracts contact tag fallbacks", async () => {
  const m = mockFetch({
    elements: [
      {
        type: "node",
        id: 1,
        lat: 55.9,
        lon: 14.3,
        tags: { "name:en": "English Name", "contact:website": "https://x", "contact:phone": "+46" },
      },
    ],
  });
  try {
    const places = await new OverpassProvider().searchPlaces({
      center: { latitude: 55.91667, longitude: 14.28333 },
      category: "camping",
      radiusKm: 20,
    });
    assertEquals(places[0].name, "English Name");
    assertEquals(places[0].website, "https://x");
    assertEquals(places[0].phone, "+46");
  } finally {
    m.restore();
  }
});

Deno.test("OverpassProvider sets identifying fields", async () => {
  const m = mockFetch({
    elements: [{ type: "node", id: 42, lat: 55.9, lon: 14.3, tags: { name: "test" } }],
  });
  try {
    const places = await new OverpassProvider().searchPlaces({
      center: { latitude: 55.91667, longitude: 14.28333 },
      category: "motorhome_stop",
      radiusKm: 20,
    });
    assertEquals(places[0].externalId, "node:42");
    assertEquals(places[0].category, "motorhome_stop");
    assertEquals(places[0].provider, "openstreetmap-overpass");
  } finally {
    m.restore();
  }
});

Deno.test("OverpassProvider throws on non-200 response", async () => {
  const m = mockFetch("nope", 500);
  try {
    await assertRejects(
      () =>
        new OverpassProvider().searchPlaces({
          center: { latitude: 0, longitude: 0 },
          category: "camping",
          radiusKm: 20,
        }),
      Error,
      "Overpass request failed",
    );
  } finally {
    m.restore();
  }
});

Deno.test("OverpassProvider sends correct OSM tag for category", async () => {
  const m = mockFetch({ elements: [] });
  try {
    await new OverpassProvider().searchPlaces({
      center: { latitude: 55.91667, longitude: 14.28333 },
      category: "shower",
      radiusKm: 20,
    });
    const body = m.calls[0].init?.body;
    assert(body instanceof URLSearchParams);
    const ql = body.get("data") ?? "";
    assert(ql.includes(`["amenity"="shower"]`), `expected amenity=shower in QL, got: ${ql}`);
  } finally {
    m.restore();
  }
});
