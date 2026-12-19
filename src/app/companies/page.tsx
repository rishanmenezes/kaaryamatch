import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { getDataContext } from "@/lib/repositories";
import { sectorLabels } from "@/lib/formatters";
import type { SectorType } from "@/types/domain";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CompanyCard } from "@/components/companies/company-card";
import { EmptyState } from "@/components/shared/empty-state";

export const metadata: Metadata = {
  title: "Companies Hiring in India",
  description:
    "Explore private-sector, public-sector (PSU), government, and non-profit employers across India.",
  alternates: { canonical: "/companies" },
};

export const dynamic = "force-dynamic";

const SECTOR_OPTIONS: SectorType[] = [
  "private",
  "public_sector",
  "government",
  "non_profit",
];

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sector?: string }>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const sector = params.sector?.trim() ?? "";

  const ctx = getDataContext();
  const companies = await ctx.companies.list({ q, sector });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="border-b border-border pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
            Companies
          </h1>
          {ctx.isSampleMode ? (
            <Badge variant="warning">Sample fixtures</Badge>
          ) : null}
        </div>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-foreground-muted">
          Browse organizations hiring across India—spanning engineering,
          manufacturing, banking, healthcare, retail, design, agriculture, and
          public sector undertakings.
        </p>

        <form
          action="/companies"
          method="GET"
          role="search"
          className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-subtle"
              aria-hidden="true"
            />
            <label htmlFor="company-search" className="sr-only">
              Search companies by name, industry, or city
            </label>
            <input
              id="company-search"
              name="q"
              type="search"
              defaultValue={q}
              placeholder="Search company, industry, or HQ city..."
              className="h-10 w-full rounded-md border border-border-strong bg-surface pl-9 pr-3 text-sm text-foreground placeholder:text-foreground-subtle focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
            />
          </div>

          <select
            name="sector"
            aria-label="Filter by sector"
            defaultValue={sector}
            className="h-10 rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 sm:w-52 cursor-pointer"
          >
            <option value="">All sectors</option>
            {SECTOR_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {sectorLabels[opt]}
              </option>
            ))}
          </select>

          <Button type="submit">Filter</Button>

          {q || sector ? (
            <Button asChild variant="ghost">
              <Link href="/companies">Reset</Link>
            </Button>
          ) : null}
        </form>
      </div>

      <div className="mt-6">
        {companies.length === 0 ? (
          <EmptyState
            title={
              !ctx.isSampleMode && !q && !sector
                ? "No company profiles published yet"
                : "No companies match your filter"
            }
            description={
              !ctx.isSampleMode && !q && !sector
                ? "Employer profiles appear here automatically alongside verified published opportunities—no placeholder hiring rosters are shown."
                : "Try clearing the search query or choosing a different sector."
            }
            actionLabel={q || sector ? "Reset filters" : "Browse jobs"}
            actionHref={q || sector ? "/companies" : "/jobs"}
          />
        ) : (
          <>
            <p className="mb-4 text-xs tabular-nums text-foreground-muted">
              Showing {companies.length}{" "}
              {ctx.isSampleMode ? "sample " : ""}compan
              {companies.length === 1 ? "y" : "ies"}
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {companies.map((item) => (
                <CompanyCard key={item.company.id} item={item} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
