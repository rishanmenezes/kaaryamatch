import { NextResponse } from "next/server";
import { z } from "zod";
import { getDataContext } from "@/lib/repositories";
import {
  savedSearchCriteriaSchema,
  type SavedSearchCriteria,
} from "@/lib/candidate/engagement";
import { createEmptyOpportunityQuery, type OpportunityQuery } from "@/lib/filters";

export const dynamic = "force-dynamic";

const hydrateRequestSchema = z.object({
  jobSlugs: z.array(z.string().trim().min(1).max(200)).max(25).default([]),
  companySlugs: z.array(z.string().trim().min(1).max(200)).max(15).default([]),
  searches: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        criteria: savedSearchCriteriaSchema,
      })
    )
    .max(10)
    .default([]),
});

async function mapWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  for (let i = 0; i < items.length; i += limit) {
    await Promise.all(items.slice(i, i + limit).map(worker));
  }
}

function toOpportunityQuery(criteria: SavedSearchCriteria): OpportunityQuery {
  const base = createEmptyOpportunityQuery();
  const combinedQ = [criteria.q, criteria.company, ...criteria.skills]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ")
    .slice(0, 160);
  return {
    ...base,
    q: combinedQ,
    locations: criteria.location,
    states: criteria.state,
    workModes: criteria.workMode,
    experience: criteria.experience,
    employmentTypes: criteria.employmentType,
    education: criteria.education ? [criteria.education] : [],
    batches: criteria.batch !== null ? [criteria.batch] : [],
    ctcMinLpa: criteria.ctcMin,
    ctcMaxLpa: criteria.ctcMax,
    category: criteria.category,
    sources: criteria.source,
    sort: criteria.sort,
    page: 1,
    pageSize: 1,
  };
}

/**
 * Stateless, read-only hydration endpoint for the browser-local /saved hub.
 * Checks current public status/freshness of bookmarked/viewed roles, followed
 * company listings, and live counts for locally saved searches.
 * NEVER persists bookmarks, history, follows, or search criteria server-side.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const parsed = hydrateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid hydration request parameters." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ctx = getDataContext();
  const { jobSlugs, companySlugs, searches } = parsed.data;
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const jobs: Record<
    string,
    { status: string; applicationDeadline: string | null; lastVerifiedAt: string }
  > = {};
  await mapWithConcurrency(Array.from(new Set(jobSlugs)), 5, async (slug) => {
    try {
      const detail = await ctx.opportunities.getBySlug(slug);
      if (detail) {
        jobs[slug] = {
          status: detail.opportunity.status,
          applicationDeadline: detail.opportunity.applicationDeadline,
          lastVerifiedAt: detail.opportunity.lastVerifiedAt,
        };
      }
    } catch {
      // Skip individual lookup failures safely
    }
  });

  const companies: Record<
    string,
    {
      openCount: number;
      recentCount: number;
      closedCount: number;
      roles: Array<{
        id: string;
        slug: string;
        title: string;
        status: string;
        lastVerifiedAt: string;
        applicationDeadline: string | null;
      }>;
    }
  > = {};

  await mapWithConcurrency(Array.from(new Set(companySlugs)), 4, async (slug) => {
    try {
      const profile = await ctx.companies.getBySlug(slug);
      if (!profile) return;
      const openRoles = profile.opportunities.filter(
        (o) => o.status === "published" || o.status === "closing_soon"
      );
      const closedRoles = profile.opportunities.filter(
        (o) => o.status === "closed" || o.status === "expired" || o.status === "archived"
      );
      const recentRoles = openRoles.filter((o) => {
        const t = new Date(
          o.originalPostedAt || o.firstDiscoveredAt || o.lastVerifiedAt
        ).getTime();
        return !Number.isNaN(t) && t >= sevenDaysAgoMs;
      });
      companies[slug] = {
        openCount: openRoles.length,
        recentCount: recentRoles.length,
        closedCount: closedRoles.length,
        roles: profile.opportunities.slice(0, 6).map((o) => ({
          id: o.id,
          slug: o.slug,
          title: o.title,
          status: o.status,
          lastVerifiedAt: o.lastVerifiedAt,
          applicationDeadline: o.applicationDeadline,
        })),
      };
    } catch {
      // Skip individual lookup failures safely
    }
  });

  const searchCounts: Record<string, { total: number; recentlyUpdated: number }> = {};
  await mapWithConcurrency(searches, 3, async (s) => {
    try {
      const [totalRes, recentRes] = await Promise.all([
        ctx.opportunities.search(toOpportunityQuery(s.criteria)),
        ctx.opportunities.search({
          ...toOpportunityQuery(s.criteria),
          postedWithin: "7d",
        }),
      ]);
      searchCounts[s.id] = {
        total: totalRes.total,
        recentlyUpdated: recentRes.total,
      };
    } catch {
      // Leave count absent on failure
    }
  });

  return NextResponse.json(
    { jobs, companies, searchCounts },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
