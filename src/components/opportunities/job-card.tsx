import Link from "next/link";
import {
  AlertTriangle,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
} from "lucide-react";
import type { OpportunityCardView } from "@/types/domain";
import {
  employmentTypeLabels,
  formatBatches,
  formatCompensation,
  formatDateIST,
  formatExperienceRange,
  statusLabels,
  workModeLabels,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { SampleBadge } from "@/components/shared/sample-badge";
import { CompanyLogo } from "@/components/shared/company-logo";
import { SourceBadge } from "@/components/opportunities/source-badge";
import { JobCardActions } from "@/components/opportunities/job-card-actions";
import { JobCardMatchBadge } from "@/components/candidate/match-badge";
import type { OpportunityMatchEvaluation } from "@/lib/candidate/matching-engine";

interface JobCardProps {
  item: OpportunityCardView;
  compact?: boolean;
  layout?: "card" | "row";
  selected?: boolean;
  onSelectPreview?: (item: OpportunityCardView) => void;
  matchEvaluation?: OpportunityMatchEvaluation | null;
  className?: string;
}

export function JobCard({
  item,
  compact = false,
  layout = "card",
  selected = false,
  onSelectPreview,
  matchEvaluation,
  className,
}: JobCardProps) {
  const locationText =
    item.locations.length === 1 && item.locations[0]
      ? item.locations[0].isRemoteProxy
        ? item.locations[0].city
        : `${item.locations[0].city}, ${item.locations[0].state}`
      : item.locations.length > 1
        ? item.locations.map((l) => l.city).join(", ")
        : "Location not specified";

  const compensationText = formatCompensation(item.compensation);
  const isUndisclosed = item.compensation.kind === "undisclosed";
  const extraSkills = Math.max(0, item.requiredSkills.length - 3);
  const postedLabel = item.originalPostedAt
    ? `Posted ${formatDateIST(item.originalPostedAt)}`
    : `Discovered ${formatDateIST(item.firstDiscoveredAt)}`;
  const isClosed =
    item.status === "closed" ||
    item.status === "expired" ||
    item.status === "archived";

  const isRow = layout === "row";

  return (
    <article
      className={cn(
        "card-interactive group relative flex flex-col justify-between rounded-xl border bg-surface p-5",
        selected
          ? "border-accent ring-1 ring-accent/35 bg-accent-soft/20"
          : "border-border",
        compact && "p-4 rounded-lg",
        isRow && "p-4 rounded-lg sm:flex-row sm:items-center sm:gap-5",
        className
      )}
    >
      <div className={cn("min-w-0 flex-1")}>
        {/* Top line: Company identity + actions */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <CompanyLogo
              name={item.company.name}
              logoUrl={item.company.logoUrl}
              size={compact || isRow ? "sm" : "md"}
              className={cn(!compact && !isRow && "h-9 w-9 rounded-lg")}
            />
            <div className="min-w-0">
              <Link
                href={`/companies/${item.company.slug}`}
                className="relative z-10 block truncate text-xs font-semibold text-foreground-muted transition-colors hover:text-accent hover:underline"
              >
                {item.company.name}
              </Link>
              <p className="truncate text-[11px] text-foreground-subtle">
                {item.company.industry}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {item.status === "closing_soon" ? (
              <Badge variant="warning" className="hidden sm:inline-flex">
                Closing soon
              </Badge>
            ) : item.status === "closed" ? (
              <Badge variant="neutral" className="hidden sm:inline-flex">
                {statusLabels[item.status]}
              </Badge>
            ) : null}
            <JobCardActions item={item} compact={compact} />
          </div>
        </div>

        {/* Title */}
        <h3
          className={cn(
            "mt-3 break-words font-semibold leading-snug tracking-[-0.015em] text-foreground",
            compact || isRow ? "text-[15px]" : "text-[16.5px]"
          )}
        >
          {onSelectPreview ? (
            <button
              type="button"
              onClick={() => onSelectPreview(item)}
              className="text-left after:absolute after:inset-0 focus-visible:outline-none cursor-pointer"
            >
              <span className="transition-colors group-hover:text-accent">
                {item.title}
              </span>
            </button>
          ) : (
            <Link
              href={`/jobs/${item.slug}`}
              className="after:absolute after:inset-0 focus-visible:outline-none"
            >
              <span className="transition-colors group-hover:text-accent">
                {item.title}
              </span>
            </Link>
          )}
        </h3>

        {/* Primary pills */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">
            {employmentTypeLabels[item.employmentType]}
          </Badge>
          <Badge variant="neutral">{workModeLabels[item.workMode]}</Badge>
          {item.status === "closing_soon" ? (
            <Badge variant="warning" className="sm:hidden">
              Closing soon
            </Badge>
          ) : isClosed ? (
            <Badge variant="neutral" className="sm:hidden">
              {statusLabels[item.status]}
            </Badge>
          ) : null}
          {item.needsReverification ? (
            <Badge variant="warning" className="gap-1">
              <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
              <span>Re-check pending</span>
            </Badge>
          ) : null}
          {item.isSample ? <SampleBadge label="Sample" /> : null}
        </div>

        {!compact && !isRow ? (
          <p className="mt-2.5 line-clamp-2 text-[13.5px] leading-relaxed text-foreground-muted">
            {item.summary}
          </p>
        ) : null}

        {!compact ? (
          <JobCardMatchBadge item={item} evaluationOverride={matchEvaluation} />
        ) : null}

        {/* Structured scannable metadata */}
        <dl
          className={cn(
            "mt-3.5 grid gap-x-4 gap-y-1.5 text-xs text-foreground-muted",
            isRow ? "grid-cols-2 md:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"
          )}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <MapPin
              className="h-3.5 w-3.5 shrink-0 text-foreground-subtle"
              aria-hidden="true"
            />
            <dt className="sr-only">Location</dt>
            <dd className="truncate">{locationText}</dd>
          </div>

          <div className="flex min-w-0 items-center gap-1.5">
            <Briefcase
              className="h-3.5 w-3.5 shrink-0 text-foreground-subtle"
              aria-hidden="true"
            />
            <dt className="sr-only">Experience</dt>
            <dd className="truncate tabular-nums">
              {formatExperienceRange(
                item.experienceBand,
                item.minExperienceYears,
                item.maxExperienceYears
              )}
            </dd>
          </div>

          <div className="flex min-w-0 items-center gap-1.5">
            <CalendarClock
              className="h-3.5 w-3.5 shrink-0 text-foreground-subtle"
              aria-hidden="true"
            />
            <dt className="sr-only">Deadline</dt>
            <dd className="truncate tabular-nums">
              {item.applicationDeadline
                ? `Closes ${formatDateIST(item.applicationDeadline)}`
                : "Rolling / unspecified"}
            </dd>
          </div>

          <div className="flex min-w-0 items-center gap-1.5">
            <Clock
              className="h-3.5 w-3.5 shrink-0 text-foreground-subtle"
              aria-hidden="true"
            />
            <dt className="sr-only">Posted or discovered date</dt>
            <dd className="truncate tabular-nums">{postedLabel}</dd>
          </div>

          {!isRow && item.graduationBatches && item.graduationBatches.length > 0 ? (
            <div className="flex min-w-0 items-center gap-1.5 sm:col-span-2">
              <GraduationCap
                className="h-3.5 w-3.5 shrink-0 text-foreground-subtle"
                aria-hidden="true"
              />
              <dt className="sr-only">Graduation batch</dt>
              <dd className="truncate tabular-nums">
                Batch {formatBatches(item.graduationBatches)}
              </dd>
            </div>
          ) : null}
        </dl>

        {!compact && !isRow && item.requiredSkills.length > 0 ? (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {item.requiredSkills.slice(0, 3).map((skill) => (
              <span
                key={skill.id}
                className="rounded-md border border-border bg-surface-muted/80 px-2 py-0.5 text-[11px] font-medium text-foreground-muted"
              >
                {skill.name}
              </span>
            ))}
            {extraSkills > 0 ? (
              <span className="rounded-md border border-border bg-transparent px-1.5 py-0.5 text-[11px] tabular-nums text-foreground-subtle">
                +{extraSkills}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Footer / Compensation, Verification Freshness & Source Attribution */}
      <div
        className={cn(
          isRow
            ? "mt-3 flex shrink-0 flex-row items-center justify-between gap-3 border-t border-border pt-3 sm:mt-0 sm:w-52 sm:flex-col sm:items-end sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5"
            : "mt-4 space-y-2.5 border-t border-border pt-3.5"
        )}
      >
        {isRow ? (
          <>
            <div
              className={cn(
                "text-sm font-semibold tabular-nums",
                isUndisclosed
                  ? "text-xs font-normal italic text-foreground-subtle"
                  : "text-foreground"
              )}
            >
              {compensationText}
            </div>
            <div className="flex flex-col items-end gap-1 text-[11px] text-foreground-subtle">
              <span className="inline-flex items-center gap-1 tabular-nums">
                {item.needsReverification ? (
                  <AlertTriangle className="h-3 w-3 text-warning" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3 w-3 text-accent" aria-hidden="true" />
                )}
                <span>
                  {item.needsReverification ? "Re-check pending" : `Verified ${formatDateIST(item.lastVerifiedAt)}`}
                </span>
              </span>
              {item.sourceCount > 0 ? (
                <span className="tabular-nums">
                  {item.sourceCount} source{item.sourceCount === 1 ? "" : "s"}
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className={cn(
                  "text-sm font-semibold tabular-nums",
                  isUndisclosed
                    ? "text-xs font-normal italic text-foreground-subtle"
                    : "text-foreground"
                )}
              >
                {compensationText}
              </div>
              <span
                className={cn(
                  "inline-flex items-center gap-1 tabular-nums text-[11px]",
                  item.needsReverification
                    ? "font-medium text-warning"
                    : "text-foreground-subtle"
                )}
              >
                {item.needsReverification ? (
                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
                )}
                <span>
                  {item.needsReverification
                    ? `Checked ${formatDateIST(item.lastVerifiedAt)}`
                    : `Verified ${formatDateIST(item.lastVerifiedAt)}`}
                </span>
              </span>
            </div>
            <SourceBadge
              sourceName={item.primarySource?.source.name ?? null}
              sourceNames={item.sourceNames}
              sourceCount={item.sourceCount}
            />
          </>
        )}
      </div>
    </article>
  );
}
