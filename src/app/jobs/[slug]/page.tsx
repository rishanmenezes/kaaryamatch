import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDataContext } from "@/lib/repositories";
import { getDeadlineUrgency } from "@/lib/formatters";
import { buildJobPostingJsonLd } from "@/lib/job-posting-jsonld";
import { JobDetailView } from "@/components/opportunities/job-detail-view";
import { JsonLd } from "@/components/shared/json-ld";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const ctx = getDataContext();
  const detail = await ctx.opportunities.getBySlug(slug);

  if (!detail) {
    return { title: "Opportunity not found" };
  }

  const isClosed =
    detail.opportunity.status === "closed" ||
    detail.opportunity.status === "expired" ||
    detail.opportunity.status === "archived" ||
    getDeadlineUrgency(detail.opportunity.applicationDeadline) === "past";

  const title = isClosed
    ? `${detail.opportunity.title} (Closed) — ${detail.company.name}`
    : `${detail.opportunity.title} — ${detail.company.name}`;

  return {
    title,
    description: detail.opportunity.summary,
    alternates: {
      canonical: `/jobs/${detail.opportunity.slug}`,
    },
    openGraph: {
      title,
      description: detail.opportunity.summary,
      type: "article",
    },
    robots: detail.opportunity.isSample
      ? { index: false, follow: false }
      : isClosed
        ? { index: false, follow: true }
        : undefined,
  };
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = getDataContext();
  const detail = await ctx.opportunities.getBySlug(slug);

  if (!detail) {
    notFound();
  }

  const jobPostingJsonLd = buildJobPostingJsonLd(detail);

  return (
    <>
      {jobPostingJsonLd ? <JsonLd data={jobPostingJsonLd} /> : null}
      <JobDetailView detail={detail} />
    </>
  );
}
