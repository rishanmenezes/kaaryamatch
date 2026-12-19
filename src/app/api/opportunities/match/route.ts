import { NextResponse } from "next/server";
import { z } from "zod";
import { candidatePreferencesSchema } from "@/lib/candidate/preferences";
import {
  countActiveFilters,
  EMPLOYMENT_TYPES,
  parseOpportunityQuery,
  type RawSearchParams,
} from "@/lib/filters";
import { getDataContext } from "@/lib/repositories";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
  Vary: "Origin",
} as const;

const matchRequestSchema = z.object({
  preferences: candidatePreferencesSchema,
  mode: z
    .enum([
      "all",
      "matching",
      "likely_eligible",
      "potential_match",
      "recent_matching",
      "deadlines_matching",
    ])
    .default("matching"),
  page: z.number().int().min(1).max(500).default(1),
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
 * Ephemeral full-database personalized matching endpoint (Milestone 6.1).
 *
 * Privacy guarantees:
 * - Anonymous read-only access against published opportunities only.
 * - Private preferences travel strictly inside the POST JSON body (zero URL leakage).
 * - Zero logging of request bodies, college names, scores, backlog status, or skills.
 * - Zero persistence (no DB writes, no candidate tables, no sessions, no shared caches).
 * - Zero calls to external AI providers.
 */
export async function POST(req: Request) {
  try {
    const rawBody = await req.json();
    const parsed = matchRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid matching request payload." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const input = parsed.data;
    const rawParams = toRawSearchParams(input.query);
    const query = parseOpportunityQuery(rawParams, {
      employmentTypes: input.lockedEmploymentTypes,
      pageSize: input.pageSize,
    });
    const hasLockedType = Boolean(
      input.lockedEmploymentTypes && input.lockedEmploymentTypes.length > 0
    );
    const hasActiveSearchFilters =
      Boolean(query.q.trim()) ||
      countActiveFilters(query, hasLockedType) > 0 ||
      hasLockedType;

    const ctx = getDataContext();
    const result = await ctx.opportunities.matchPersonalized({
      preferences: input.preferences,
      mode: input.mode,
      query,
      page: input.page,
      pageSize: input.pageSize,
      hasActiveSearchFilters,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to evaluate personalized matches right now." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
