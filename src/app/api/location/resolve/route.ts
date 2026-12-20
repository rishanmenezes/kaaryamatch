import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveManualLocationQuery } from "@/lib/geo/geocoder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
} as const;

const resolveSchema = z.object({
  query: z.string().trim().min(2).max(120),
});

/**
 * Explicit one-shot manual city / Indian PIN code resolver.
 * Never used for autocomplete and never accepts raw GPS coordinates.
 */
export async function POST(req: Request) {
  try {
    const raw = await req.json();
    const parsed = resolveSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a city name or 6-digit Indian PIN code." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = await resolveManualLocationQuery(parsed.data.query);
    if (!result.ok) {
      const status =
        result.code === "rate_limited"
          ? 429
          : result.code === "not_found" || result.code === "outside_india"
            ? 404
            : result.code === "invalid_query"
              ? 400
              : 503;
      return NextResponse.json(
        { error: result.message, code: result.code },
        { status, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        label: result.label,
        lat: result.lat,
        lon: result.lon,
        precisionLevel: result.precisionLevel,
        source: result.source,
        attribution: result.attribution,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to resolve location right now." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
