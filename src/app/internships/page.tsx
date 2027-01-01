import type { Metadata } from "next";
import { parseOpportunityQuery, type RawSearchParams } from "@/lib/filters";
import { getDataContext } from "@/lib/repositories";
import { DiscoveryShell } from "@/components/opportunities/discovery-shell";

export const metadata: Metadata = {
  title: "Internships in India",
  description:
    "Discover paid, academic, remote, and on-site internships across engineering, finance, pharmacy, design, operations, and more in India.",
  alternates: { canonical: "/internships" },
  openGraph: {
    url: "/internships",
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

export default async function InternshipsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const params = await searchParams;
  const ctx = getDataContext();
  const query = parseOpportunityQuery(params, {
    lockedEmploymentTypes: ["internship"],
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
      basePath="/internships"
      title="Internships in India"
      description="Pre-filtered discovery for remote, hybrid, and on-site internships across technology, healthcare, engineering, finance, and design."
      result={result}
      query={query}
      locations={locations}
      sources={sources}
      categories={categories}
      lockedEmploymentTypes={["internship"]}
    />
  );
}
