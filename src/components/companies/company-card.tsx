import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin } from "lucide-react";
import type { CompanyDirectoryItem } from "@/types/domain";
import { sectorLabels } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { SampleBadge } from "@/components/shared/sample-badge";
import { CompanyLogo } from "@/components/shared/company-logo";

interface CompanyCardProps {
  item: CompanyDirectoryItem;
}

export function CompanyCard({ item }: CompanyCardProps) {
  const { company, officeLocations, activeOpportunityCount, upcomingEventCount } =
    item;

  return (
    <article className="card-interactive group relative flex flex-col justify-between rounded-xl border border-border bg-surface p-5">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <CompanyLogo
            name={company.name}
            logoUrl={company.logoUrl}
            size="md"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">{sectorLabels[company.sector]}</Badge>
            {company.isSample ? <SampleBadge label="Sample" /> : null}
          </div>
        </div>

        <h3 className="mt-4 text-base font-semibold tracking-[-0.015em] text-foreground">
          <Link
            href={`/companies/${company.slug}`}
            className="after:absolute after:inset-0 focus-visible:outline-none"
          >
            <span className="transition-colors group-hover:text-accent">
              {company.name}
            </span>
          </Link>
        </h3>

        <p className="mt-1 text-xs font-medium text-foreground-subtle">
          {company.industry}
        </p>

        <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-foreground-muted">
          {company.description}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-foreground-muted">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-foreground-subtle" aria-hidden="true" />
            <span>
              HQ: {company.headquartersCity}
              {officeLocations.length > 1
                ? ` (+${officeLocations.length - 1} cities)`
                : ""}
            </span>
          </span>
          {upcomingEventCount > 0 ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <CalendarDays
                className="h-3.5 w-3.5 text-foreground-subtle"
                aria-hidden="true"
              />
              <span>
                {upcomingEventCount} event{upcomingEventCount === 1 ? "" : "s"}
              </span>
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-border pt-3.5 text-xs">
        <span className="font-medium tabular-nums text-foreground">
          {activeOpportunityCount}{" "}
          {company.isSample ? "sample" : "listed"} role
          {activeOpportunityCount === 1 ? "" : "s"}
        </span>
        <span className="inline-flex items-center gap-1 font-medium text-accent">
          View profile
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}
