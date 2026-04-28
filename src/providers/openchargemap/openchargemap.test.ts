import { assert, assertEquals, assertRejects, assertThrows } from "@std/assert";
import { OpenChargeMapProvider } from "./index.ts";
import type { PlaceSearchQuery } from "../../types.ts";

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

const center = { latitude: 55.91667, longitude: 14.28333 };
const evQuery: PlaceSearchQuery = { center, category: "ev_charger", radiusKm: 20 };

Deno.test("OpenChargeMapProvider rejects empty API key", () => {
  assertThrows(
    () => new OpenChargeMapProvider(""),
    Error,
    "requires an API key",
  );
});

Deno.test("OpenChargeMapProvider returns [] for non-ev categories without calling fetch", async () => {
  const m = mockFetch([]);
  try {
    const p = new OpenChargeMapProvider("test-key");
    const r = await p.searchPlaces({ center, category: "camping", radiusKm: 20 });
    assertEquals(r, []);
    assertEquals(m.calls.length, 0);
  } finally {
    m.restore();
  }
});

Deno.test("OpenChargeMapProvider parses POI fields", async () => {
  const m = mockFetch([
    {
      ID: 12345,
      AddressInfo: {
        Title: "Ionity Åhus",
        Latitude: 55.92,
        Longitude: 14.29,
        ContactTelephone1: "+46 12 345 67",
        RelatedURL: "https://ionity.eu",
      },
      OperatorInfo: { Title: "Ionity" },
    },
  ]);
  try {
    const p = new OpenChargeMapProvider("test-key");
    const places = await p.searchPlaces(evQuery);
    assertEquals(places.length, 1);
    assertEquals(places[0].name, "Ionity Åhus");
    assertEquals(places[0].latitude, 55.92);
    assertEquals(places[0].longitude, 14.29);
    assertEquals(places[0].website, "https://ionity.eu");
    assertEquals(places[0].phone, "+46 12 345 67");
    assertEquals(places[0].externalId, "openchargemap:12345");
    assertEquals(places[0].category, "ev_charger");
    assertEquals(places[0].provider, "openchargemap");
    assert(places[0].distanceKm > 0);
  } finally {
    m.restore();
  }
});

Deno.test("OpenChargeMapProvider falls back to operator name when title missing", async () => {
  const m = mockFetch([
    {
      ID: 1,
      AddressInfo: { Latitude: 55.9, Longitude: 14.3 },
      OperatorInfo: { Title: "Recharge" },
    },
  ]);
  try {
    const places = await new OpenChargeMapProvider("test-key").searchPlaces(evQuery);
    assertEquals(places[0].name, "Recharge");
  } finally {
    m.restore();
  }
});

Deno.test("OpenChargeMapProvider drops POIs without coordinates", async () => {
  const m = mockFetch([
    { ID: 1, AddressInfo: { Title: "no-coords" } },
    { ID: 2, AddressInfo: { Title: "ok", Latitude: 55.9, Longitude: 14.3 } },
  ]);
  try {
    const places = await new OpenChargeMapProvider("test-key").searchPlaces(evQuery);
    assertEquals(places.length, 1);
    assertEquals(places[0].name, "ok");
  } finally {
    m.restore();
  }
});

Deno.test("OpenChargeMapProvider sorts by distance ascending", async () => {
  const m = mockFetch([
    { ID: 1, AddressInfo: { Title: "far", Latitude: 56.0, Longitude: 14.5 } },
    { ID: 2, AddressInfo: { Title: "near", Latitude: 55.92, Longitude: 14.29 } },
    { ID: 3, AddressInfo: { Title: "mid", Latitude: 55.95, Longitude: 14.35 } },
  ]);
  try {
    const places = await new OpenChargeMapProvider("test-key").searchPlaces(evQuery);
    assertEquals(places.map((p) => p.name), ["near", "mid", "far"]);
  } finally {
    m.restore();
  }
});

Deno.test("OpenChargeMapProvider sends X-API-Key header and km distance", async () => {
  const m = mockFetch([]);
  try {
    await new OpenChargeMapProvider("secret-key").searchPlaces(evQuery);
    assertEquals(m.calls.length, 1);
    const url = new URL(m.calls[0].url);
    assertEquals(url.searchParams.get("distanceunit"), "KM");
    assertEquals(url.searchParams.get("distance"), "20");
    const headers = new Headers(m.calls[0].init?.headers);
    assertEquals(headers.get("x-api-key"), "secret-key");
  } finally {
    m.restore();
  }
});

Deno.test("OpenChargeMapProvider throws on non-200 response", async () => {
  const m = mockFetch("nope", 500);
  try {
    await assertRejects(
      () => new OpenChargeMapProvider("test-key").searchPlaces(evQuery),
      Error,
      "OpenChargeMap request failed",
    );
  } finally {
    m.restore();
  }
});
