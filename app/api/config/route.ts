import { NextResponse } from "next/server";
import { getMode } from "@/lib/flashpoint";
import { getMapsMode } from "@/lib/maps";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    mapsMode: getMapsMode(),
    mode: getMode(),
    maxPerSession: Number(process.env.MAX_USDC_PER_SESSION ?? 5),
  });
}
