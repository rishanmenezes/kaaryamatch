import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Building,
  CalendarClock,
  Code2,
  Factory,
  HeartPulse,
  Landmark,
  MapPin,
  Megaphone,
  Palette,
  Sprout,
  Truck,
  Users,
  Wrench,
} from "lucide-react";
import { siteConfig } from "@/config/site";
import { getDataContext } from "@/lib/repositories";
import { employmentTypeLabels, formatDayMonthIST } from "@/lib/formatters";
import { SectionHeader } from "@/components/shared/section-header";
import { EmptyState } from "@/components/shared/empty-state";
import { JsonLd } from "@/components/shared/json-ld";
import { SearchBar } from "@/components/opportunities/search-bar";
import { JobCard } from "@/components/opportunities/job-card";
import { CompanyCard } from "@/components/companies/company-card";

export const metadata: Metadata = {
  title: {
    absolute: siteConfig.seoTitle,
  },
  description: siteConfig.description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: siteConfig.locale,
    url: siteConfig.url,
    siteName: siteConfig.name,
    title: siteConfig.seoTitle,
    description: siteConfig.description,
  },
};

export const dynamic = "force-dynamic";

const categoryShortcuts = [
  { label: "Internships", href: "/internships" },
  { label: "Fresher Jobs", href: "/jobs?experience=fresher" },
  { label: "Off-Campus Drives", href: "/off-campus" },
  { label: "Walk-In Interviews", href: "/walk-in-jobs" },
  { label: "Government & PSU", href: "/jobs?employmentType=government" },
  { label: "Apprenticeships", href: "/jobs?employmentType=apprenticeship" },
  { label: "Graduate Trainees", href: "/jobs?employmentType=graduate_trainee" },
  { label: "Remote (India)", href: "/jobs?workMode=remote" },
] as const;

const industryTracks = [
  { label: "Core Engineering", href: "/jobs?category=core-engineering", icon: Wrench },
  { label: "Software & Data", href: "/jobs?category=software-data", icon: Code2 },
  { label: "Manufacturing", href: "/jobs?category=manufacturing", icon: Factory },
  { label: "Healthcare & Pharma", href: "/jobs?category=healthcare-pharma", icon: HeartPulse },
  { label: "Banking & Finance", href: "/jobs?category=banking-finance", icon: Landmark },
  { label: "Operations & Logistics", href: "/jobs?category=operations-supply", icon: Truck },
  { label: "Government & PSU", href: "/jobs?employmentType=government", icon: Building },
  { label: "Design & Media", href: "/jobs?category=design-media", icon: Palette },
  { label: "Agriculture & Field Ops", href: "/jobs?category=agriculture-field", icon: Sprout },
  { label: "HR, Legal & Administration", href: "/jobs?category=hr-legal-admin", icon: Users },
  { label: "Sales & Marketing", href: "/jobs?category=sales-marketing", icon: Megaphone },
] as const;

function diversifyByCompany<T extends { company: { id: string } }>(
  items: T[],
  limit: number
): T[] {
  const selected: T[] = [];
  const seenCompanies = new Set<string>();
  const remaining: T[] = [];

  for (const item of items) {
    if (!seenCompanies.has(item.company.id)) {
      selected.push(item);
      seenCompanies.add(item.company.id);
    } else {
      remaining.push(item);
    }
  }

  return [...selected, ...remaining].slice(0, limit);
}

export default async function HomePage() {
  const ctx = getDataContext();

  const [latestOpportunities, upcomingDeadlines, featuredCompanies] =
    await Promise.all([
      ctx.opportunities.getRecentlyAdded(100),
      ctx.opportunities.getUpcomingDeadlines(5),
      ctx.companies.getFeatured(6),
    ]);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteConfig.url}/#website`,
        name: siteConfig.name,
        url: siteConfig.url,
        description: siteConfig.description,
        inLanguage: "en-IN",
        potentialAction: {
          "@type": "SearchAction",
          target: `${siteConfig.url}/jobs?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "Organization",
        "@id": `${siteConfig.url}/#organization`,
        name: siteConfig.name,
        url: siteConfig.url,
        logo: `${siteConfig.url}/icon.svg`,
        description: siteConfig.supportingMessage,
      },
    ],
  };

  const hasDeadlines = upcomingDeadlines.length > 0;
  const homepageOpportunities = diversifyByCompany(latestOpportunities, 6);

  return (
    <div>
      <JsonLd data={jsonLd} />

      {/* 1. Focused Search Hero */}
      <section className="relative overflow-hidden border-b border-border bg-surface">
        <div
          className="hero-vignette pointer-events-none absolute inset-0"
          aria-hidden="true"
        />
        <div
          className="hero-grid-bg pointer-events-none absolute inset-0"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="max-w-3xl">
            <h1 className="text-3xl font-bold leading-[1.08] tracking-[-0.035em] text-foreground sm:text-5xl">
              Find the opportunities that{" "}
              <span className="brand-gradient-text">match your career.</span>
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-relaxed text-foreground-muted sm:text-base">
              Government, PSU, and private-sector jobs, internships,
              apprenticeships, and walk-ins across India.
            </p>
          </div>

          <div className="mt-7 max-w-4xl">
            <SearchBar variant="hero" />
          </div>

          {/* Single consolidated shortcut rail */}
          <div className="no-scrollbar mt-5 flex max-w-4xl flex-wrap items-center gap-2">
            {categoryShortcuts.map((chip) => (
              <Link
                key={chip.href}
                href={chip.href}
                className="rounded-full border border-border bg-surface/90 px-3 py-1.5 text-xs font-medium text-foreground-muted transition-colors hover:border-accent-border hover:bg-accent-soft/60 hover:text-accent"
              >
                {chip.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Recently Added Opportunities (+ upcoming deadlines when populated) */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <SectionHeader
          title="Recently added opportunities"
          actionLabel="Browse all jobs"
          actionHref="/jobs"
        />

        {homepageOpportunities.length === 0 ? (
          <EmptyState
            className="mt-5"
            title="No published opportunities yet"
            description="Verified openings across India will appear here once published."
            actionLabel="Browse jobs"
            actionHref="/jobs"
            secondaryLabel="Companies"
            secondaryHref="/companies"
          />
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div
              className={
                hasDeadlines
                  ? "grid grid-cols-1 gap-4 md:grid-cols-2 lg:col-span-8"
                  : "grid grid-cols-1 gap-4 md:grid-cols-2 lg:col-span-12"
              }
            >
              {homepageOpportunities.map((item) => (
                <JobCard key={item.id} item={item} />
              ))}
            </div>

            {hasDeadlines ? (
              <aside className="lg:col-span-4">
                <div className="overflow-hidden rounded-xl border border-border bg-surface">
                  <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                      <CalendarClock
                        className="h-4 w-4 text-accent"
                        aria-hidden="true"
                      />
                      <span>Closing soon</span>
                    </h3>
                    <Link
                      href="/jobs?sort=deadline"
                      className="text-xs font-medium text-accent hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  <ul className="divide-y divide-border">
                    {upcomingDeadlines.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={`/opportunities/${item.slug}`}
                          className="group flex items-start gap-3 p-3.5 transition-colors hover:bg-surface-muted/70"
                        >
                          <div
                            className={`flex w-14 shrink-0 flex-col items-center rounded-lg border px-1.5 py-1 text-center ${
                              item.status === "closing_soon"
                                ? "border-warning-border bg-warning-soft text-warning"
                                : "border-border bg-surface-muted text-foreground"
                            }`}
                          >
                            <span className="text-[11px] font-semibold tabular-nums">
                              {formatDayMonthIST(item.applicationDeadline)}
                            </span>
                            <span className="text-[9px] uppercase tracking-wider opacity-75">
                              Closes
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-sm font-medium leading-snug text-foreground transition-colors group-hover:text-accent">
                              {item.title}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-foreground-muted">
                              {item.company.name} ·{" "}
                              {employmentTypeLabels[item.employmentType]}
                            </p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>
            ) : null}
          </div>
        )}
      </section>

      {/* 3. Companies Hiring (shown only once real companies are published) */}
      {featuredCompanies.length > 0 ? (
        <section className="border-t border-border bg-surface-muted/40">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
            <SectionHeader
              title="Companies hiring"
              actionLabel="All companies"
              actionHref="/companies"
            />
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {featuredCompanies.map((item) => (
                <CompanyCard key={item.company.id} item={item} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* 4. Browse by Industry (compact single grid) */}
      <section
        className={`border-t border-border ${
          featuredCompanies.length > 0 ? "bg-background" : "bg-surface-muted/40"
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
          <SectionHeader
            title="Browse by sector"
            actionLabel="All jobs"
            actionHref="/jobs"
          />

          <div className="mt-5 flex flex-wrap gap-2 sm:grid sm:grid-cols-2 sm:gap-2.5 lg:grid-cols-4">
            {industryTracks.map((sector) => {
              const Icon = sector.icon;
              return (
                <Link
                  key={sector.label}
                  href={sector.href}
                  className="group inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-accent-border hover:text-accent sm:flex sm:gap-2.5 sm:px-3.5 sm:py-3 sm:text-sm"
                >
                  <Icon
                    className="h-3.5 w-3.5 shrink-0 text-foreground-subtle transition-colors group-hover:text-accent sm:h-4 sm:w-4"
                    aria-hidden="true"
                  />
                  <span className="sm:truncate">{sector.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Popular Indian Locations (compact link pills) */}
      <section
        className={`border-t border-border ${
          featuredCompanies.length > 0 ? "bg-surface-muted/40" : "bg-background"
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
          <SectionHeader title="Browse by location" />

          <div className="mt-5 flex flex-wrap gap-2">
            {siteConfig.popularLocations.map((loc) => (
              <Link
                key={loc.slug}
                href={`/jobs?location=${loc.slug}`}
                className="group inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-accent-border hover:text-accent"
              >
                <MapPin
                  className="h-3.5 w-3.5 shrink-0 text-foreground-subtle transition-colors group-hover:text-accent"
                  aria-hidden="true"
                />
                <span>{loc.name}</span>
                <ArrowRight
                  className="hidden h-3 w-3 text-accent opacity-0 transition-opacity group-hover:opacity-100 sm:inline"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
