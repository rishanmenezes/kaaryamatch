import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getOpportunityCanonicalUrl } from "@/lib/canonical-url";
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
    return {
      title: "Opportunity not found",
      robots: { index: false, follow: false },
    };
  }

  const isClosed =
    detail.opportunity.status === "closed" ||
    detail.opportunity.status === "expired" ||
    detail.opportunity.status === "archived" ||
    getDeadlineUrgency(detail.opportunity.applicationDeadline) === "past";

  const title = isClosed
    ? `${detail.opportunity.title} (Closed) — ${detail.company.name}`
    : `${detail.opportunity.title} — ${detail.company.name}`;

  const canonicalUrl = getOpportunityCanonicalUrl(detail.opportunity.slug);

  return {
    title,
    description: detail.opportunity.summary,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description: detail.opportunity.summary,
      url: canonicalUrl,
      siteName: siteConfig.name,
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: detail.opportunity.summary,
    },
    robots: detail.opportunity.isSample
      ? { index: false, follow: false }
      : isClosed
        ? { index: false, follow: true }
        : undefined,
  };
}

export default async function OpportunityDetailPage({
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
