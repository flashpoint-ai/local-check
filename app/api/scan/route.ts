// GET /api/scan?business=coffee+shops&area=Durham,+NC
// The free half as JSON, for your own agent: the review themes for a kind of place in an area.
// It returns theme labels, counts and place links, not Google's summary text.
import { NextResponse } from "next/server";
import { runStep } from "@/lib/check";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const business = url.searchParams.get("business") ?? "";
  const area = url.searchParams.get("area") ?? "";
  try {
    const a = await runStep("scan", { business, area });
    const b = await runStep("themes", { business, area, scan: a.scan });
    const scan = a.scan!;
    return NextResponse.json({
      business: scan.business,
      area: scan.area,
      source: scan.source,
      places: scan.places.map(({ ref, id, placeUrl, reviewsUrl }) => ({ ref, id, placeUrl, reviewsUrl })),
      themes: b.board,
      attribution: scan.source === "demo" ? "Demo data" : "Google Maps",
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
