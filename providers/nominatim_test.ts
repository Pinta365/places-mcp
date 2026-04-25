import { assert, assertEquals, assertRejects } from "@std/assert";
import { NominatimProvider } from "./nominatim.ts";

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

Deno.test("NominatimProvider parses a typical result", async () => {
  const m = mockFetch([
    {
      osm_type: "relation",
      osm_id: 2897498,
      lat: "55.9235165",
      lon: "14.2955222",
      display_name: "Åhus, Kristianstads kommun, Skåne län, Sverige",
      name: "Åhus",
      address: { country: "Sverige", country_code: "se", state: "Skåne län" },
    },
  ]);
  try {
    const matches = await new NominatimProvider().findLocation("Åhus", 5);
    assertEquals(matches.length, 1);
    const r = matches[0];
    assertEquals(r.name, "Åhus");
    assertEquals(r.country, "Sverige");
    assertEquals(r.countryCode, "SE");
    assertEquals(r.admin1, "Skåne län");
    assertEquals(r.latitude, 55.9235165);
    assertEquals(r.longitude, 14.2955222);
    assertEquals(r.osmType, "relation");
    assertEquals(r.osmId, 2897498);
  } finally {
    m.restore();
  }
});

Deno.test("NominatimProvider falls back to first display_name segment when name is missing", async () => {
  const m = mockFetch([
    {
      osm_type: "node",
      osm_id: 1,
      lat: "0",
      lon: "0",
      display_name: "Some Place, Some Region, Some Country",
    },
  ]);
  try {
    const matches = await new NominatimProvider().findLocation("anything", 1);
    assertEquals(matches[0].name, "Some Place");
    assertEquals(matches[0].displayName, "Some Place, Some Region, Some Country");
  } finally {
    m.restore();
  }
});

Deno.test("NominatimProvider handles missing address gracefully", async () => {
  const m = mockFetch([
    { osm_type: "node", osm_id: 1, lat: "0", lon: "0", display_name: "Nowhere", name: "Nowhere" },
  ]);
  try {
    const matches = await new NominatimProvider().findLocation("nowhere", 1);
    assertEquals(matches[0].country, null);
    assertEquals(matches[0].countryCode, null);
    assertEquals(matches[0].admin1, null);
  } finally {
    m.restore();
  }
});

Deno.test("NominatimProvider returns empty array on empty response", async () => {
  const m = mockFetch([]);
  try {
    const matches = await new NominatimProvider().findLocation("xyz", 5);
    assertEquals(matches, []);
  } finally {
    m.restore();
  }
});

Deno.test("NominatimProvider throws on non-200 response", async () => {
  const m = mockFetch("nope", 500);
  try {
    await assertRejects(
      () => new NominatimProvider().findLocation("Åhus", 5),
      Error,
      "Nominatim request failed",
    );
  } finally {
    m.restore();
  }
});

Deno.test("NominatimProvider sends a meaningful User-Agent", async () => {
  const m = mockFetch([]);
  try {
    await new NominatimProvider().findLocation("Åhus", 5);
    const headers = new Headers(m.calls[0].init?.headers);
    const ua = headers.get("user-agent") ?? "";
    assert(ua.includes("places-mcp"), `expected places-mcp in User-Agent, got: ${ua}`);
  } finally {
    m.restore();
  }
});
