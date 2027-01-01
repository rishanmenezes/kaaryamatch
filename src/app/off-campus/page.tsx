import type { Metadata } from "next";
import { parseOpportunityQuery, type RawSearchParams } from "@/lib/filters";
import { getDataContext } from "@/lib/repositories";
import { DiscoveryShell } from "@/components/opportunities/discovery-shell";

export const metadata: Metadata = {
  title: "Off-Campus Drives",
  description:
    "Track off-campus recruitment drives, campus nominations, and pooled hiring programmes for recent Indian graduates.",
  alternates: { canonical: "/off-campus" },
  openGraph: {
    url: "/off-campus",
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

export default async function OffCampusPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const params = await searchParams;
  const ctx = getDataContext();
  const query = parseOpportunityQuery(params, {
    lockedEmploymentTypes: ["off_campus", "campus_drive"],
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
      basePath="/off-campus"
      title="Off-Campus & Campus Drives"
      description="Structured hiring drives, national pooled tests, and graduation-batch recruitment programmes across industries in India."
      result={result}
      query={query}
      locations={locations}
      sources={sources}
      categories={categories}
      lockedEmploymentTypes={["off_campus", "campus_drive"]}
      emptyState={{
        title: "No off-campus drives currently listed",
        description:
          "This section only shows off-campus and campus recruitment drives. Browse other open jobs and internships while new drives are verified.",
        actionLabel: "Browse all opportunities",
        actionHref: "/jobs",
        secondaryLabel: "Browse internships",
        secondaryHref: "/internships",
      }}
    />
  );
}
