import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Building,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  Code2,
  Compass,
  Factory,
  FileSearch,
  GraduationCap,
  HeartPulse,
  Landmark,
  Layers,
  MapPin,
  Palette,
  SearchCode,
  Truck,
  Users,
  Wrench,
} from "lucide-react";
import { siteConfig } from "@/config/site";
import { getDataContext } from "@/lib/repositories";
import {
  employmentTypeLabels,
  formatCompensation,
  formatDateIST,
  formatDayMonthIST,
} from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/shared/section-header";
import { EmptyState } from "@/components/shared/empty-state";
import { SampleBadge } from "@/components/shared/sample-badge";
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

const quickCategoryIcons = {
  internship: GraduationCap,
  fresher: Briefcase,
  off_campus: Users,
  walk_in: CalendarDays,
} as const;

const industryTracks = [
  { label: "Core Engineering", hint: "Electrical, mechanical & civil", href: "/jobs?category=core-engineering", icon: Wrench },
  { label: "Software & Data", hint: "Engineering, QA & analytics", href: "/jobs?category=software-data", icon: Code2 },
  { label: "Manufacturing", hint: "CNC, plants & quality", href: "/jobs?category=manufacturing", icon: Factory },
  { label: "Healthcare & Pharma", hint: "Clinical, lab & pharmacy", href: "/jobs?category=healthcare-pharma", icon: HeartPulse },
  { label: "Banking & Finance", hint: "Credit, risk & commercial", href: "/jobs?category=banking-finance", icon: Landmark },
  { label: "Operations & Logistics", hint: "Supply chain & retail hubs", href: "/jobs?category=operations-supply", icon: Truck },
  { label: "Government & PSU", hint: "Direct recruitment notices", href: "/jobs?employmentType=government", icon: Building },
  { label: "Design & Media", hint: "Product design & content", href: "/jobs?category=design-media", icon: Palette },
] as const;

const suggestedSearches = [
  { label: "Graduate Trainee", href: "/jobs?q=Graduate" },
  { label: "Remote (India)", href: "/jobs?workMode=remote" },
  { label: "Apprenticeship", href: "/jobs?employmentType=apprenticeship" },
  { label: "Fresher (0–1 yr)", href: "/jobs?experience=fresher" },
  { label: "Walk-In", href: "/walk-in-jobs" },
  { label: "Government / PSU", href: "/jobs?employmentType=government" },
] as const;

const careerToolPreviews = [
  {
    title: "Application Readiness Checklist",
    description:
      "Verify resumes, mark sheets, photo ID, IST deadlines, and official URL safety before applying.",
    status: "Available",
    icon: CheckSquare,
    href: "/career-tools#readiness-checklist",
  },
  {
    title: "Boolean Search String Builder",
    description:
      "Generate crisp query strings with one-click templates for official career portals and search engines.",
    status: "Available",
    icon: SearchCode,
    href: "/career-tools#search-builder",
  },
  {
    title: "Side-by-Side Comparison",
    description:
      "Queue up to 3 listings from any card to compare disclosed CTC, batches, mode, and deadlines.",
    status: "Available",
    icon: Layers,
    href: "/jobs",
  },
  {
    title: "Eligibility & Batch Matcher",
    description:
      "Compare your degree, accepted branches, graduation batch, and skills locally against every published listing.",
    status: "Available",
    icon: FileSearch,
    href: "/jobs",
  },
] as const;

export default async function HomePage() {
  const ctx = getDataContext();

  const [
    latestOpportunities,
    recentlyAdded,
    upcomingDeadlines,
    featuredCompanies,
  ] = await Promise.all([
    ctx.opportunities.getLatest(4),
    ctx.opportunities.getRecentlyAdded(6),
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

  return (
    <div>
      <JsonLd data={jsonLd} />

      {/* 1. Commanding Editorial Search Hero */}
      <section className="relative overflow-hidden border-b border-border bg-surface">
        <div
          className="hero-vignette pointer-events-none absolute inset-0"
          aria-hidden="true"
        />
        <div
          className="hero-grid-bg pointer-events-none absolute inset-0"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent-border bg-accent-soft/75 px-3.5 py-1 text-xs font-medium text-accent shadow-2xs backdrop-blur-xs">
              <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">
                India career discovery · No login required
              </span>
            </div>

            <h1 className="mt-5 text-3xl font-bold leading-[1.07] tracking-[-0.035em] text-foreground sm:text-5xl lg:text-[54px]">
              Find the opportunities that{" "}
              <span className="brand-gradient-text">match your career.</span>
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-foreground-muted sm:text-[17.5px]">
              {siteConfig.supportingMessage}
            </p>
          </div>

          <div className="mt-8 max-w-4xl">
            <SearchBar variant="hero" />
          </div>

          <div className="mt-4 max-w-4xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium text-foreground-subtle">
                Quick searches:
              </span>
              {suggestedSearches.map((chip) => (
                <Link
                  key={chip.href}
                  href={chip.href}
                  className="rounded-md border border-border bg-surface/90 px-2.5 py-1 text-foreground-muted transition-colors hover:border-border-strong hover:bg-muted hover:text-foreground"
                >
                  {chip.label}
                </Link>
              ))}
            </div>
          </div>

          {/* 2. Quick Navigation Bento Strip */}
          <div className="mt-12 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {siteConfig.quickCategories.map((cat) => {
              const Icon = quickCategoryIcons[cat.key];
              return (
                <Link
                  key={cat.href}
                  href={cat.href}
                  className="card-interactive group flex items-start gap-3.5 rounded-xl border border-border bg-surface/95 p-4 backdrop-blur-xs"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-muted text-foreground-subtle transition-colors group-hover:border-accent-border group-hover:bg-accent-soft group-hover:text-accent">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-semibold text-foreground transition-colors group-hover:text-accent">
                        {cat.label}
                      </span>
                      <ArrowRight
                        className="h-3.5 w-3.5 -translate-x-1 text-accent opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-0.5 text-xs leading-snug text-foreground-muted">
                      {cat.description}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-foreground-subtle">
            <span className="font-medium text-foreground-muted">
              More tracks:
            </span>
            {siteConfig.secondaryQuickLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="underline-offset-4 transition-colors hover:text-accent hover:underline"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Browse by Industry (All-Sector India Coverage) */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <SectionHeader
          title="Explore across industries"
          description="Built for the entire Indian workforce—spanning private enterprise, core manufacturing, banking, healthcare, and public-sector undertakings."
          actionLabel="All categories"
          actionHref="/jobs"
        />

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {industryTracks.map((sector) => {
            const Icon = sector.icon;
            return (
              <Link
                key={sector.label}
                href={sector.href}
                className="card-interactive group flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3.5"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-surface-muted text-foreground-subtle transition-colors group-hover:bg-accent-soft group-hover:text-accent">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-accent">
                    {sector.label}
                  </p>
                  <p className="truncate text-xs text-foreground-subtle">
                    {sector.hint}
                  </p>
                </div>
                <ArrowUpRight
                  className="h-3.5 w-3.5 shrink-0 text-foreground-subtle opacity-0 transition-opacity group-hover:opacity-100"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>
      </section>

      {/* 4. Latest Opportunities */}
      <section className="border-t border-border bg-surface-muted/40">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
          <SectionHeader
            title="Latest opportunities"
            description={
              ctx.isSampleMode
                ? "Recently verified fictional sample fixtures showcasing multi-source cards, bookmarking, and side-by-side comparison."
                : "Recently verified openings consolidated from permitted sources and direct employer portals."
            }
            actionLabel="Browse all jobs"
            actionHref="/jobs"
          />

          {latestOpportunities.length === 0 ? (
            <EmptyState
              className="mt-6"
              title="No published opportunities yet"
              description="Verified government, PSU, and private-sector openings across India will appear here as soon as they are published. Meanwhile, explore career tools or save your search preferences locally."
              actionLabel="Explore jobs page"
              actionHref="/jobs"
              secondaryLabel="Open career tools"
              secondaryHref="/career-tools"
            />
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
              {latestOpportunities.map((item) => (
                <JobCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 5. Recently Added Ledger + Upcoming Deadlines */}
      <section className="border-t border-border bg-background">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <SectionHeader
                title="Recently added jobs"
                description="Newly discovered roles ordered by first-seen timestamp."
                actionLabel="Sort by newest"
                actionHref="/jobs?sort=recent"
              />

              {recentlyAdded.length === 0 ? (
                <EmptyState
                  className="mt-6"
                  title="No newly published listings yet"
                  description="Newly verified opportunities will be listed here chronologically with their first-discovered and last-verified IST dates."
                />
              ) : (
                <div className="mt-6 overflow-hidden rounded-xl border border-border bg-surface">
                  <ul className="divide-y divide-border">
                    {recentlyAdded.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={`/jobs/${item.slug}`}
                          className="group relative flex flex-col gap-2 p-4 transition-colors hover:bg-surface-muted/70 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <span
                            className="absolute inset-y-2 left-0 w-0.5 rounded-r bg-accent opacity-0 transition-opacity group-hover:opacity-100"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 pl-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-foreground transition-colors group-hover:text-accent">
                                {item.title}
                              </span>
                              {item.sourceCount > 1 ? (
                                <Badge variant="accent" className="tabular-nums">
                                  {item.sourceCount} sources
                                </Badge>
                              ) : null}
                              {item.isSample ? <SampleBadge label="Sample" /> : null}
                            </div>
                            <p className="mt-1 text-xs text-foreground-muted">
                              <span className="font-medium text-foreground/85">
                                {item.company.name}
                              </span>
                              {" · "}
                              {employmentTypeLabels[item.employmentType]}
                              {" · "}
                              {item.locations.map((l) => l.city).join(", ")}
                            </p>
                          </div>

                          <div className="flex shrink-0 flex-row items-center gap-4 pl-1 text-xs sm:flex-col sm:items-end sm:gap-0.5 sm:pl-0">
                            <span
                              className={`font-semibold tabular-nums ${
                                item.compensation.kind === "undisclosed"
                                  ? "font-normal italic text-foreground-subtle"
                                  : "text-foreground"
                              }`}
                            >
                              {formatCompensation(item.compensation)}
                            </span>
                            <span className="tabular-nums text-foreground-subtle">
                              Added {formatDateIST(item.firstDiscoveredAt)}
                            </span>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="lg:col-span-4">
              <SectionHeader
                title="Hiring deadlines"
                description="Upcoming cut-offs in IST."
                actionLabel="Full calendar"
                actionHref="/hiring-calendar"
              />

              {upcomingDeadlines.length === 0 ? (
                <EmptyState
                  className="mt-6"
                  icon={<CalendarClock className="h-5 w-5" aria-hidden="true" />}
                  title="No deadlines tracked yet"
                  description="Application close dates, walk-in windows, and public-sector exam dates will appear here."
                />
              ) : (
                <div className="mt-6 overflow-hidden rounded-xl border border-border bg-surface">
                  <ul className="divide-y divide-border">
                    {upcomingDeadlines.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={`/jobs/${item.slug}`}
                          className="group flex items-start gap-3.5 p-4 transition-colors hover:bg-surface-muted/70"
                        >
                          <div
                            className={`flex w-16 shrink-0 flex-col items-center rounded-lg border px-2 py-1.5 text-center ${
                              item.status === "closing_soon"
                                ? "border-warning-border bg-warning-soft text-warning"
                                : "border-border bg-surface-muted text-foreground"
                            }`}
                          >
                            <span className="text-xs font-semibold tabular-nums">
                              {formatDayMonthIST(item.applicationDeadline)}
                            </span>
                            <span className="text-[10px] uppercase tracking-wider opacity-75">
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
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Companies Hiring */}
      <section className="border-t border-border bg-surface-muted/40">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
          <SectionHeader
            title="Companies hiring"
            description={
              ctx.isSampleMode
                ? "Illustrative multi-sector company records demonstrating private, PSU, and non-profit profiles."
                : "Organizations across private industry, public sector undertakings, and institutions."
            }
            actionLabel="All companies"
            actionHref="/companies"
          />

          {featuredCompanies.length === 0 ? (
            <EmptyState
              className="mt-6"
              title="No company profiles published yet"
              description="Employer profiles appear automatically alongside verified published opportunities—no placeholder hiring rosters are shown."
              actionLabel="Open companies directory"
              actionHref="/companies"
            />
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {featuredCompanies.map((item) => (
                <CompanyCard key={item.company.id} item={item} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 7. Popular Indian Job Locations (balanced 3×5 grid) */}
      <section className="border-t border-border bg-background">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
          <SectionHeader
            title="Popular Indian job locations"
            description="Jump straight to opportunities by employment hub or pan-India remote eligibility."
          />

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {siteConfig.popularLocations.map((loc) => (
              <Link
                key={loc.slug}
                href={`/jobs?location=${loc.slug}`}
                className="card-interactive group flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3.5 py-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <MapPin
                    className="h-4 w-4 shrink-0 text-foreground-subtle transition-colors group-hover:text-accent"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {loc.name}
                    </p>
                    <p className="truncate text-[11px] text-foreground-subtle">
                      {loc.state}
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0 -translate-x-1 text-accent opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Career Tools Preview */}
      <section className="border-t border-border bg-surface-muted/40">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
          <SectionHeader
            title="Candidate workspace & tools"
            description="Browser-based utilities built for Indian job seekers—zero registration, zero tracking."
            actionLabel="Open career tools"
            actionHref="/career-tools"
          />

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {careerToolPreviews.map((tool) => {
              const Icon = tool.icon;
              return (
                <Link
                  key={tool.title}
                  href={tool.href}
                  className="card-interactive group flex flex-col rounded-xl border border-border bg-surface p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface-muted text-foreground-subtle transition-colors group-hover:border-accent-border group-hover:bg-accent-soft group-hover:text-accent">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <Badge
                      variant={tool.status === "Available" ? "accent" : "neutral"}
                    >
                      {tool.status}
                    </Badge>
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-foreground transition-colors group-hover:text-accent">
                    {tool.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-foreground-muted">
                    {tool.description}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
