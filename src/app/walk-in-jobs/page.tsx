import type { Metadata } from "next";
import { parseOpportunityQuery, type RawSearchParams } from "@/lib/filters";
import { getDataContext } from "@/lib/repositories";
import { DiscoveryShell } from "@/components/opportunities/discovery-shell";

export const metadata: Metadata = {
  title: "Walk-In Interviews in India",
  description:
    "Find scheduled in-person walk-in interview drives across manufacturing, operations, retail, IT, healthcare, and customer support in India.",
  alternates: { canonical: "/walk-in-jobs" },
  openGraph: {
    url: "/walk-in-jobs",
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

export default async function WalkInJobsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const params = await searchParams;
  const ctx = getDataContext();
  const query = parseOpportunityQuery(params, {
    lockedEmploymentTypes: ["walk_in"],
    pageSize: 8,
  });

  const [result, locations, sources, categories] = await Promise.all([
    ctx.opportunities.search(query),
    ctx.reference.getLocations(),
    ctx.reference.getSources(),
    ctx.reference.getCategories(),
  ]);

  return (
    <DiscoveryShell
      basePath="/walk-in-jobs"
      title="Walk-In Interviews"
      description="Scheduled in-person interview days across Indian cities with venue details, reporting windows, and required document checklists."
      result={result}
      query={query}
      locations={locations}
      sources={sources}
      categories={categories}
      lockedEmploymentTypes={["walk_in"]}
    />
  );
}
