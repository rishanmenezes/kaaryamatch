import { NextResponse } from "next/server";
import { z } from "zod";
import {
  EMPLOYMENT_TYPES,
  parseOpportunityQuery,
  type RawSearchParams,
} from "@/lib/filters";
import {
  DEFAULT_NEARBY_RADIUS_KM,
  NEARBY_RADIUS_OPTIONS,
  type NearbyRadiusKm,
} from "@/lib/geo/distance";
import { getDataContext } from "@/lib/repositories";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
  Vary: "Origin",
} as const;

const nearbyRequestSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lon: z.number().finite().min(-180).max(180),
  radiusKm: z
    .number()
    .int()
    .refine(
      (v): v is NearbyRadiusKm =>
        (NEARBY_RADIUS_OPTIONS as readonly number[]).includes(v),
      { message: "Radius must be 10, 25, 50, or 100 km." }
    )
    .default(DEFAULT_NEARBY_RADIUS_KM),
  sort: z
    .enum(["distance", "recent", "deadline", "compensation_high", "verified"])
    .default("distance"),
  page: z.number().int().min(1).max(200).default(1),
  pageSize: z.number().int().min(1).max(24).default(8),
  lockedEmploymentTypes: z.array(z.enum(EMPLOYMENT_TYPES)).optional(),
  query: z.record(z.string(), z.unknown()).optional(),
});

function toRawSearchParams(obj: Record<string, unknown> | undefined): RawSearchParams {
  const out: RawSearchParams = {};
  if (!obj) return out;
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === "string") out[key] = value;
    else if (Array.isArray(value)) {
      out[key] = value.filter((v): v is string => typeof v === "string");
    }
  }
  return out;
}

/**
 * Ephemeral nearby opportunity discovery endpoint.
 *
 * Privacy guarantees:
 * - Coordinates travel strictly in the POST request body (never URLs, cookies, or logs).
 * - Zero database persistence of user coordinates.
 * - Zero calls to Groq, Nominatim, or any external AI/tracking provider.
 * - Returns rounded approximate distance only (never raw opportunity coordinates).
 */
export async function POST(req: Request) {
  try {
    const raw = await req.json();
    const parsed = nearbyRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid nearby search request." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const input = parsed.data;
    const rawParams = toRawSearchParams(input.query);
    const query = parseOpportunityQuery(rawParams, {
      employmentTypes: input.lockedEmploymentTypes,
      pageSize: input.pageSize,
    });

    const ctx = getDataContext();
    const result = await ctx.opportunities.searchNearby({
      lat: input.lat,
      lon: input.lon,
      radiusKm: input.radiusKm,
      query,
      sort: input.sort,
      page: input.page,
      pageSize: input.pageSize,
      remoteLimit: 12,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to run nearby search right now." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
