import type { Metadata } from "next";
import { parseOpportunityQuery, type RawSearchParams } from "@/lib/filters";
import { getDataContext } from "@/lib/repositories";
import { DiscoveryShell } from "@/components/opportunities/discovery-shell";

export const metadata: Metadata = {
  title: "Jobs in India",
  description:
    "Search government and private jobs, fresher vacancies, experienced roles, internships, off-campus drives, walk-ins, and apprenticeships across India.",
  alternates: { canonical: "/jobs" },
  openGraph: {
    url: "/jobs",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "KaaryaMatch",
      },
    ],
  },
};

export const dynamic = "force-dynamic";

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const params = await searchParams;
  const ctx = getDataContext();
  const query = parseOpportunityQuery(params, { pageSize: 8 });

  const [result, locations, sources, categories] = await Promise.all([
    ctx.opportunities.search(query),
    ctx.reference.getLocations(),
    ctx.reference.getSources(),
    ctx.reference.getCategories(),
  ]);

  return (
    <DiscoveryShell
      basePath="/jobs"
      title="Jobs in India"
      description="Unified discovery across fresher jobs, experienced roles, graduate trainee programmes, apprenticeships, off-campus drives, walk-in interviews, and public-sector openings."
      result={result}
      query={query}
      locations={locations}
      sources={sources}
      categories={categories}
    />
  );
}
