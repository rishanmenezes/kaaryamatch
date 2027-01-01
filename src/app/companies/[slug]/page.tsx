import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Globe,
  MapPin,
} from "lucide-react";
import { getDataContext } from "@/lib/repositories";
import {
  formatDateTimeIST,
  hiringEventTypeLabels,
  sectorLabels,
} from "@/lib/formatters";
import { siteConfig } from "@/config/site";
import { isSafeExternalUrl } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { CompanyLogo } from "@/components/shared/company-logo";
import { JobCard } from "@/components/opportunities/job-card";
import { FollowCompanyButton } from "@/components/companies/follow-company-button";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const ctx = getDataContext();
  const profile = await ctx.companies.getBySlug(slug);

  if (!profile) {
    return {
      title: "Company not found",
      robots: { index: false, follow: false },
    };
  }

  const title = profile.company.name;
  const description =
    profile.company.description?.trim() ||
    `Explore verified Indian job openings, internships, and hiring events from ${profile.company.name}.`;
  const canonicalUrl = new URL(
    `/companies/${encodeURIComponent(profile.company.slug)}`,
    siteConfig.url
  ).toString();

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: siteConfig.name,
      locale: siteConfig.locale,
      type: "website",
      images: [
        {
          url: new URL("/opengraph-image", siteConfig.url).toString(),
          width: 1200,
          height: 630,
          alt: `${profile.company.name} on ${siteConfig.name}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    robots: undefined,
  };
}

export default async function CompanyProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = getDataContext();
  const profile = await ctx.companies.getBySlug(slug);

  if (!profile) {
    notFound();
  }

  const { company, officeLocations, opportunities, upcomingEvents } = profile;
  const careersSafe = isSafeExternalUrl(company.careersUrl)
    ? company.careersUrl
    : null;

  return (
    <div className="printable-content mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <Link
        href="/companies"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to companies</span>
      </Link>

      <header className="mt-5 rounded-lg border border-border bg-surface p-6 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <CompanyLogo
              name={company.name}
              logoUrl={company.logoUrl}
              size="lg"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{sectorLabels[company.sector]}</Badge>
                <Badge
                  variant="neutral"
                  className="max-w-full whitespace-normal break-words"
                >
                  {company.industry}
                </Badge>
              </div>

              <h1 className="mt-2.5 text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
                {company.name}
              </h1>

              <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground-muted">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-foreground-subtle" aria-hidden="true" />
                  HQ: {company.headquartersCity}, {company.headquartersState}
                </span>
                {company.companySizeLabel ? (
                  <span>{company.companySizeLabel}</span>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <FollowCompanyButton
              company={{
                id: company.id,
                slug: company.slug,
                name: company.name,
                industry: company.industry,
                sector: company.sector,
                logoUrl: company.logoUrl,
                headquartersCity: company.headquartersCity,
                headquartersState: company.headquartersState,
              }}
            />
            {careersSafe ? (
              <Button asChild variant="outline" size="sm">
                <a href={careersSafe} target="_blank" rel="noopener noreferrer">
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Careers portal</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </Button>
            ) : null}
          </div>
        </div>

        <p className="mt-5 max-w-3xl text-sm leading-relaxed text-foreground-muted">
          {company.description}
        </p>

        {officeLocations.length > 0 ? (
          <div className="mt-5 border-t border-border pt-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-foreground-subtle">
              Listed Indian Locations
            </h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {officeLocations.map((loc) => (
                <Link
                  key={loc.id}
                  href={`/jobs?location=${loc.slug}`}
                  className="rounded-sm border border-border bg-surface-muted px-2.5 py-0.5 text-xs text-foreground-muted transition-colors hover:border-border-strong hover:text-foreground"
                >
                  {loc.city}
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </header>

      <div className="print-stack-grid mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <section
          aria-labelledby="open-roles-heading"
          className="lg:col-span-8"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="open-roles-heading"
              className="text-xl font-semibold tracking-[-0.02em] text-foreground"
            >
              Published opportunities
            </h2>
            <span className="text-xs tabular-nums text-foreground-subtle">
              {opportunities.length} listed
            </span>
          </div>

          {opportunities.length === 0 ? (
            <EmptyState
              className="mt-4"
              title="No active openings linked"
              description="Check back once new verified listings are published from permitted sources."
            />
          ) : (
            <div className="mt-4 space-y-3.5">
              {opportunities.map((item) => (
                <JobCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </section>

        <aside
          aria-labelledby="company-events-heading"
          className="lg:col-span-4"
        >
          <h2
            id="company-events-heading"
            className="text-lg font-semibold tracking-[-0.02em] text-foreground"
          >
            Hiring events & deadlines
          </h2>

          {upcomingEvents.length === 0 ? (
            <EmptyState
              className="mt-4 py-8"
              icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
              title="No upcoming events"
              description="Walk-in dates, drives, and deadlines linked to this organization will appear here."
            />
          ) : (
            <div className="mt-4 space-y-3">
              {upcomingEvents.map(({ event, location }) => (
                <article
                  key={event.id}
                  className="rounded-lg border border-border bg-surface p-4"
                >
                  <Badge variant="outline">
                    {hiringEventTypeLabels[event.eventType]}
                  </Badge>
                  <h3 className="mt-2 text-sm font-semibold text-foreground">
                    {event.title}
                  </h3>
                  <p className="mt-1 text-xs tabular-nums text-foreground-muted">
                    {formatDateTimeIST(event.startsAt)}
                  </p>
                  <p className="mt-0.5 text-xs text-foreground-subtle">
                    {location?.city ?? "Location TBD"}
                    {event.venueDetails ? ` · ${event.venueDetails}` : ""}
                  </p>
                </article>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
