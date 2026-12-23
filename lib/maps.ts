// Google Maps "Maps Experience agent tools", the free half of Local Check.
//
// One call to search_places (REST: POST https://mapstools.googleapis.com/v1:searchText)
// with includeExtendedDetails returns an AI summary built from review insights,
// plus the places it cites. Pro SKU: 5,000 free calls a month, then $14 per 1,000.
// The same tools are on Google's MCP server at https://mapstools.googleapis.com/mcp,
// so your own agent can call them directly.
//
// Docs: https://developers.google.com/maps/ai/maps-experience-agent-tools
//
// Google's terms for this content, which this app follows:
// - Show the Google Maps sources right after the summary, with each place's link.
// - Don't let a model store, cache or train on the content. Local Check sends no
//   Maps text to any model or to Flashpoint, only theme labels it picks out itself.
// - Don't keep the summary. The downloadable brief carries theme labels and place links only.

import { DEMO_SCAN } from "./mock-maps";
import type { MapsPlace, MapsScan } from "./types";

const env = (k: string, fallback = "") => process.env[k]?.trim() || fallback;

/**
 * MAPS_MODE wins if you set it. If you don't, a pasted key turns real scans on when the
 * app runs on your computer. A Vercel URL is public, so there you opt in with MAPS_MODE=live.
 */
export function getMapsMode(): "mock" | "live" {
  const mode = env("MAPS_MODE");
  if (mode) return mode === "live" ? "live" : "mock";
  return env("GOOGLE_MAPS_API_KEY") && !process.env.VERCEL ? "live" : "mock";
}

export const queryFor = (business: string, area: string) => `${business.trim()} in ${area.trim()}`;

export async function scanArea(business: string, area: string): Promise<MapsScan> {
  if (getMapsMode() === "mock") {
    await new Promise((r) => setTimeout(r, Number(process.env.MOCK_DELAY_MS ?? 900)));
    return { ...DEMO_SCAN, scanned_at: new Date().toISOString() };
  }
  if (!business.trim() || !area.trim()) throw new Error("Enter a kind of place and an area.");
  const key = env("GOOGLE_MAPS_API_KEY");
  if (!key) throw new Error("MAPS_MODE=live needs GOOGLE_MAPS_API_KEY in .env.local or your Vercel project settings.");

  const pageSize = Math.max(1, Math.min(10, Number(env("MAPS_PAGE_SIZE", "10"))));
  const extended = env("MAPS_EXTENDED", "true") !== "false";
  const query = queryFor(business, area);
  const res = await fetch(env("MAPS_API_URL", "https://mapstools.googleapis.com/v1:searchText"), {
    method: "POST",
    headers: { "content-type": "application/json", "X-Goog-Api-Key": key },
    body: JSON.stringify({ textQuery: query, pageSize, includeExtendedDetails: extended, languageCode: env("MAPS_LANGUAGE", "en") }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Google Maps said HTTP ${res.status}. ${body.slice(0, 300)}`);
  }
  const json = (await res.json()) as Record<string, unknown>;
  const scan = parseSearch(json, { business, area, query });
  // Page size 6 to 10 or extended details puts the call on the Pro SKU.
  scan.sku = extended || pageSize > 5 ? "pro" : "essentials";
  if (!scan.summary) throw new Error("Google Maps returned no summary for that search. Try a broader area or another kind of place.");
  return scan;
}

/** Read a search_places reply. Field names follow Google's docs; anything missing is tolerated. */
export function parseSearch(json: Record<string, unknown>, ctx: { business: string; area: string; query: string }): MapsScan {
  const raw = (Array.isArray(json.places) ? json.places : []) as Record<string, unknown>[];
  const places: MapsPlace[] = raw.map((p, ref) => {
    const links = (p.googleMapsLinks ?? p.google_maps_links ?? {}) as Record<string, unknown>;
    const display = p.displayName ?? p.display_name ?? p.title;
    const name: string =
      typeof display === "string" && display
        ? display
        : display && typeof display === "object" && typeof (display as { text?: unknown }).text === "string"
          ? (display as { text: string }).text
          : `Place ${ref + 1}`;
    const attr = p.attribution;
    const attribution =
      typeof attr === "string"
        ? attr
        : attr && typeof attr === "object"
          ? String((attr as Record<string, unknown>).provider ?? (attr as Record<string, unknown>).text ?? "Google Maps")
          : undefined;
    return {
      ref,
      id: String(p.id ?? p.place ?? ref),
      name,
      placeUrl: str(links.placeUrl ?? links.place_url),
      reviewsUrl: str(links.reviewsUrl ?? links.reviews_url),
      attribution,
    };
  });
  return {
    business: ctx.business,
    area: ctx.area,
    query: ctx.query,
    summary: String(json.summary ?? ""),
    places,
    source: "google-maps",
    sku: "pro",
    scanned_at: new Date().toISOString(),
  };
}

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
