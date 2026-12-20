import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  GraduationCap,
  Info,
  Layers,
  MapPin,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import type { OpportunityDetailView } from "@/types/domain";
import {
  accessMethodLabels,
  employmentTypeLabels,
  formatBatches,
  formatCompensation,
  formatDateIST,
  formatDateTimeIST,
  formatExperienceRange,
  getDeadlineUrgency,
  hiringEventTypeLabels,
  sectorLabels,
  statusLabels,
  workModeLabels,
} from "@/lib/formatters";
import {
  getHostnameLabel,
  isReservedExampleUrl,
  isSafeExternalUrl,
} from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SampleBadge } from "@/components/shared/sample-badge";
import { CompanyLogo } from "@/components/shared/company-logo";
import { JobCard } from "@/components/opportunities/job-card";
import { JobDetailActions } from "@/components/opportunities/job-detail-actions";
import { RecordRecentlyViewed } from "@/components/opportunities/record-recently-viewed";
import { JobEligibilityChecker } from "@/components/candidate/job-eligibility-checker";
import type { SavedOpportunitySnapshot } from "@/components/opportunities/candidate-workspace-provider";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 0,
});

interface JobDetailViewProps {
  detail: OpportunityDetailView;
}

function MetadataRow({
  icon,
  label,
  value,
  muted,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  muted?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <div className="mt-0.5 text-foreground-subtle">{icon}</div>
      <div className="min-w-0 flex-1">
        <dt className="text-[11px] font-medium uppercase tracking-wider text-foreground-subtle">
          {label}
        </dt>
        <dd
          className={`mt-0.5 text-sm leading-snug ${
            muted ? "italic text-foreground-subtle" : "font-medium text-foreground"
          }`}
        >
          {value}
        </dd>
      </div>
    </div>
  );
}

function isDescriptionHeadingLine(line: string, nextLine: string | undefined): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 64) return false;
  if (/^[\-\*•▪◦–\d]/.test(trimmed)) return false;
  if (trimmed.endsWith(":")) return true;
  if (/[.!?]$/.test(trimmed)) return false;
  if (!nextLine) return false;
  return (
    /^[A-Za-z][A-Za-z0-9\s,&/()'–-]{1,62}$/.test(trimmed) &&
    trimmed.split(/\s+/).length <= 7
  );
}

function FormattedDescription({ paragraphs }: { paragraphs: string[] }) {
  return (
    <div className="mt-3 space-y-4 text-sm leading-relaxed text-foreground-muted">
      {paragraphs.map((rawBlock, blockIdx) => {
        const lines = rawBlock
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);

        if (lines.length === 0) return null;

        const nodes: React.ReactNode[] = [];
        let i = 0;

        while (i < lines.length) {
          const line = lines[i]!;
          const next = lines[i + 1];

          if (/^[•▪◦\-\*–]\s+/.test(line)) {
            const items: string[] = [];
            while (i < lines.length && /^[•▪◦\-\*–]\s+/.test(lines[i]!)) {
              items.push(lines[i]!.replace(/^[•▪◦\-\*–]\s+/, "").trim());
              i += 1;
            }
            nodes.push(
              <ul
                key={`ul-${blockIdx}-${i}`}
                className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-foreground-muted"
              >
                {items.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            );
            continue;
          }

          if (/^\d+\.\s+/.test(line)) {
            const items: string[] = [];
            while (i < lines.length && /^\d+\.\s+/.test(lines[i]!)) {
              items.push(lines[i]!.replace(/^\d+\.\s+/, "").trim());
              i += 1;
            }
            nodes.push(
              <ol
                key={`ol-${blockIdx}-${i}`}
                className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-foreground-muted"
              >
                {items.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ol>
            );
            continue;
          }

          if (i === 0 && isDescriptionHeadingLine(line, next)) {
            nodes.push(
              <h3
                key={`h-${blockIdx}-${i}`}
                className="text-sm font-semibold text-foreground"
              >
                {line.replace(/:$/, "")}
              </h3>
            );
            i += 1;
            continue;
          }

          nodes.push(
            <p
              key={`p-${blockIdx}-${i}`}
              className="text-sm leading-relaxed text-foreground-muted"
            >
              {line}
            </p>
          );
          i += 1;
        }

        return (
          <div key={blockIdx} className="space-y-2">
            {nodes}
          </div>
        );
      })}
    </div>
  );
}

export function JobDetailView({ detail }: JobDetailViewProps) {
  const {
    opportunity,
    company,
    category,
    locations,
    requiredSkills,
    preferredSkills,
    sourceReferences,
    statusHistory,
    relatedEvents,
    similarOpportunities,
  } = detail;

  const primaryRef =
    sourceReferences.find((r) => r.isPrimary) ?? sourceReferences[0] ?? null;
  const secondaryRefs = sourceReferences.filter((r) => r.id !== primaryRef?.id);

  const officialUrl = opportunity.officialApplicationUrl ?? primaryRef?.applicationUrl ?? null;
  const safeOfficialUrl = isSafeExternalUrl(officialUrl) ? officialUrl : null;
  const isExampleDestination = isReservedExampleUrl(safeOfficialUrl);
  const officialHostLabel = getHostnameLabel(safeOfficialUrl);
  const primarySourceHostLabel = getHostnameLabel(primaryRef?.sourceUrl ?? null);
  const applyDiffersFromPrimarySource =
    Boolean(safeOfficialUrl && primaryRef?.sourceUrl) &&
    officialHostLabel !== primarySourceHostLabel;

  const deadlineUrgency = getDeadlineUrgency(opportunity.applicationDeadline);
  const isDeadlinePast = deadlineUrgency === "past";
  const isClosedOrExpired =
    opportunity.status === "closed" ||
    opportunity.status === "expired" ||
    opportunity.status === "archived" ||
    isDeadlinePast;
  const effectiveStatusLabel =
    opportunity.status === "closed" || opportunity.status === "archived"
      ? statusLabels[opportunity.status]
      : opportunity.status === "expired" || isDeadlinePast
        ? "Deadline passed"
        : deadlineUrgency === "urgent"
          ? "Closing soon"
          : statusLabels[opportunity.status];
  const needsReverification = Boolean(opportunity.needsReverification);

  const locationDisplay =
    locations.length > 0
      ? locations.map((l) => `${l.city} (${l.state})`).join(", ")
      : "Not specified";

  const compensationText = formatCompensation(opportunity.compensation);
  const compUndisclosed = opportunity.compensation.kind === "undisclosed";

  const actionSnapshot: SavedOpportunitySnapshot = {
    id: opportunity.id,
    slug: opportunity.slug,
    title: opportunity.title,
    companyId: company.id,
    companyName: company.name,
    companySlug: company.slug,
    companyLogoUrl: company.logoUrl,
    employmentType: opportunity.employmentType,
    workMode: opportunity.workMode,
    locationText:
      locations.length > 0
        ? locations.map((l) => l.city).join(", ")
        : "Not specified",
    experienceBand: opportunity.experienceBand,
    minExperienceYears: opportunity.minExperienceYears,
    maxExperienceYears: opportunity.maxExperienceYears,
    graduationBatches: opportunity.graduationBatches,
    compensation: opportunity.compensation,
    applicationDeadline: opportunity.applicationDeadline,
    lastVerifiedAt: opportunity.lastVerifiedAt,
    sourceCount: sourceReferences.length,
    status: opportunity.status,
    isSample: Boolean(opportunity.isSample),
    savedAt: opportunity.lastVerifiedAt,
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 pb-28 sm:px-6 lg:px-8 lg:py-10 lg:pb-12">
      <RecordRecentlyViewed
        entry={{
          id: opportunity.id,
          slug: opportunity.slug,
          title: opportunity.title,
          companyName: company.name,
          companySlug: company.slug,
          companyLogoUrl: company.logoUrl,
          locationText:
            locations.length > 0
              ? locations.map((l) => l.city).join(", ")
              : "Not specified",
          employmentType: opportunity.employmentType,
          workMode: opportunity.workMode,
          status: opportunity.status,
          applicationDeadline: opportunity.applicationDeadline,
          lastVerifiedAt: opportunity.lastVerifiedAt,
          isSample: Boolean(opportunity.isSample),
        }}
      />
      <Link
        href="/jobs"
        className="no-print inline-flex items-center gap-1.5 text-sm font-medium text-foreground-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to all opportunities</span>
      </Link>

      {/* Title Header + Above-the-Fold 4-Fact Strip */}
      <header className="mt-5 rounded-xl border border-border bg-surface p-6 sm:p-7 surface-shadow">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {employmentTypeLabels[opportunity.employmentType]}
          </Badge>
          <Badge variant="neutral">{workModeLabels[opportunity.workMode]}</Badge>
          {category ? <Badge variant="neutral">{category.name}</Badge> : null}
          <Badge
            variant={
              isClosedOrExpired
                ? "danger"
                : deadlineUrgency === "urgent" ||
                    opportunity.status === "closing_soon"
                  ? "warning"
                  : "accent"
            }
          >
            {effectiveStatusLabel}
          </Badge>
          {needsReverification ? (
            <Badge variant="warning" className="gap-1">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              <span>Re-verification pending</span>
            </Badge>
          ) : null}
          {opportunity.isSample ? (
            <SampleBadge label="Sample fixture — not a live opening" />
          ) : null}
        </div>

        {isClosedOrExpired ? (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs leading-relaxed text-danger"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>
                {opportunity.status === "closed"
                  ? "This opportunity is closed."
                  : opportunity.status === "archived"
                    ? "This opportunity is archived."
                    : "The application deadline for this listing has passed."}
              </strong>{" "}
              {opportunity.applicationDeadline
                ? `Deadline was ${formatDateIST(opportunity.applicationDeadline)}. `
                : ""}
              Applications may no longer be accepted on the official portal.
            </span>
          </div>
        ) : null}

        {needsReverification ? (
          <div
            role="status"
            className="mt-3 flex items-start gap-2.5 rounded-lg border border-warning-border bg-warning-soft px-3.5 py-2.5 text-xs leading-relaxed text-warning"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Re-verification pending.</strong> Details below were last
              checked on {formatDateIST(opportunity.lastVerifiedAt)} and have
              been flagged for re-checking. Always confirm eligibility, pay, and
              deadline on the official destination before applying.
            </span>
          </div>
        ) : null}

        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-foreground sm:text-3xl">
          {opportunity.title}
        </h1>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-foreground-muted">
            <Link
              href={`/companies/${company.slug}`}
              className="inline-flex items-center gap-2 font-medium text-foreground hover:text-accent hover:underline"
            >
              <CompanyLogo name={company.name} logoUrl={company.logoUrl} size="sm" />
              <span>{company.name}</span>
            </Link>
            <span className="text-foreground-subtle">
              {company.industry} · {sectorLabels[company.sector]}
            </span>
          </div>

          <JobDetailActions snapshot={actionSnapshot} summary={opportunity.summary} />
        </div>

        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-foreground-muted">
          {opportunity.summary}
        </p>

        {/* Quick-scan 4-column summary strip */}
        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-5 sm:grid-cols-4">
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wider text-foreground-subtle">
              Compensation
            </dt>
            <dd
              className={`mt-1 text-sm font-semibold tabular-nums ${
                compUndisclosed
                  ? "font-normal italic text-foreground-subtle"
                  : "text-foreground"
              }`}
            >
              {compensationText}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wider text-foreground-subtle">
              Location
            </dt>
            <dd className="mt-1 text-sm font-medium text-foreground">
              {locations.length > 0
                ? locations.map((l) => l.city).join(", ")
                : "Not specified"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wider text-foreground-subtle">
              Experience
            </dt>
            <dd className="mt-1 text-sm font-medium tabular-nums text-foreground">
              {formatExperienceRange(
                opportunity.experienceBand,
                opportunity.minExperienceYears,
                opportunity.maxExperienceYears
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wider text-foreground-subtle">
              Deadline (IST)
            </dt>
            <dd
              className={`mt-1 text-sm font-medium tabular-nums ${
                isDeadlinePast
                  ? "text-danger"
                  : deadlineUrgency === "urgent" ||
                      opportunity.status === "closing_soon"
                    ? "text-warning"
                    : opportunity.applicationDeadline
                      ? "text-foreground"
                      : "italic text-foreground-subtle"
              }`}
            >
              {opportunity.applicationDeadline
                ? `${formatDateIST(opportunity.applicationDeadline)}${
                    isDeadlinePast
                      ? " (Passed)"
                      : deadlineUrgency === "urgent"
                        ? " (Soon)"
                        : ""
                  }`
                : "Rolling / unspecified"}
            </dd>
          </div>
        </dl>
      </header>

      {/* Section jump navigation */}
      <nav
        aria-label="Jump to section"
        className="no-print no-scrollbar mt-5 flex items-center gap-1.5 overflow-x-auto border-b border-border pb-3 text-xs font-medium text-foreground-muted"
      >
        {[
          { label: "Description", href: "#desc-heading" },
          { label: "Responsibilities", href: "#resp-heading" },
          { label: "Skills & Eligibility", href: "#skills-heading" },
          { label: "My Fit Check", href: "#eligibility-check" },
          { label: "Hiring Process", href: "#apply-inst-heading" },
          { label: "Sources", href: "#sources-heading" },
        ].map((anchor) => (
          <a
            key={anchor.href}
            href={anchor.href}
            className="shrink-0 rounded-md px-2.5 py-1.5 transition-colors hover:bg-muted hover:text-foreground"
          >
            {anchor.label}
          </a>
        ))}
      </nav>

      {/* Main Content + Metadata Sidebar */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-8">
          {/* Role Description */}
          <section aria-labelledby="desc-heading">
            <h2
              id="desc-heading"
              className="scroll-mt-24 text-lg font-semibold tracking-[-0.02em] text-foreground"
            >
              Description
            </h2>
            {opportunity.description.length > 0 ? (
              <FormattedDescription paragraphs={opportunity.description} />
            ) : (
              <p className="mt-3 text-sm italic text-foreground-subtle">
                Detailed description was not disclosed by the source.
              </p>
            )}
          </section>

          {/* Responsibilities */}
          <section aria-labelledby="resp-heading" className="border-t border-border pt-7">
            <h2
              id="resp-heading"
              className="scroll-mt-24 text-lg font-semibold tracking-[-0.02em] text-foreground"
            >
              Responsibilities
            </h2>
            {opportunity.responsibilities.length > 0 ? (
              <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-foreground-muted">
                {opportunity.responsibilities.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-1 h-3.5 w-3.5 shrink-0 text-accent"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm italic text-foreground-subtle">
                Not disclosed by source.
              </p>
            )}
          </section>

          {/* Skills */}
          <section aria-labelledby="skills-heading" className="border-t border-border pt-7">
            <h2
              id="skills-heading"
              className="scroll-mt-24 text-lg font-semibold tracking-[-0.02em] text-foreground"
            >
              Skills & Qualifications
            </h2>

            <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
                  Required skills
                </h3>
                {requiredSkills.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {requiredSkills.map((skill) => (
                      <Badge key={skill.id} variant="neutral">
                        {skill.name}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm italic text-foreground-subtle">
                    Not specified
                  </p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
                  Preferred skills
                </h3>
                {preferredSkills.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {preferredSkills.map((skill) => (
                      <Badge key={skill.id} variant="outline">
                        {skill.name}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm italic text-foreground-subtle">
                    Not specified
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 rounded-lg border border-border bg-surface-muted/60 p-4 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
                  Education
                </h3>
                <p className="mt-1 text-sm text-foreground">
                  {opportunity.education && opportunity.education.length > 0
                    ? opportunity.education.join(" · ")
                    : "Not specified"}
                </p>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
                  Graduation batch
                </h3>
                <p className="mt-1 text-sm tabular-nums text-foreground">
                  {formatBatches(opportunity.graduationBatches)}
                </p>
              </div>
              {opportunity.acceptedBranches &&
              opportunity.acceptedBranches.length > 0 ? (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
                    Accepted branches
                  </h3>
                  <p className="mt-1 text-sm text-foreground">
                    {opportunity.acceptedBranches.join(", ")}
                  </p>
                </div>
              ) : null}
              {opportunity.academicRequirements ? (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
                    Academic criteria
                  </h3>
                  <p className="mt-1 text-sm text-foreground">
                    {opportunity.academicRequirements}
                  </p>
                </div>
              ) : null}
              {opportunity.backlogPolicy ? (
                <div className="sm:col-span-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
                    Backlog policy
                  </h3>
                  <p className="mt-1 text-sm text-foreground">
                    {opportunity.backlogPolicy}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="mt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
                Eligibility notes
              </h3>
              {opportunity.eligibilityNotes &&
              opportunity.eligibilityNotes.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-foreground-muted">
                  {opportunity.eligibilityNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm italic text-foreground-subtle">
                  Additional eligibility criteria were not disclosed. Confirm on
                  the original application page.
                </p>
              )}
            </div>
          </section>

          {/* Personal Eligibility & Skills Gap Checker (account-free, local only) */}
          <JobEligibilityChecker detail={detail} />

          {/* Application & Hiring Process */}
          <section aria-labelledby="apply-inst-heading" className="border-t border-border pt-7">
            <h2
              id="apply-inst-heading"
              className="scroll-mt-24 text-lg font-semibold tracking-[-0.02em] text-foreground"
            >
              Application &amp; Hiring Process
            </h2>
            {opportunity.applicationInstructions.length > 0 ? (
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-foreground-muted">
                {opportunity.applicationInstructions.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm italic text-foreground-subtle">
                Hiring stages and step-by-step instructions were not disclosed
                by the source. Follow the instructions on the official
                application destination.
              </p>
            )}
          </section>

          {/* Related Hiring Events */}
          {relatedEvents.length > 0 ? (
            <section aria-labelledby="events-heading" className="border-t border-border pt-7">
              <h2
                id="events-heading"
                className="text-lg font-semibold tracking-[-0.02em] text-foreground"
              >
                Related Hiring Events
              </h2>
              <div className="mt-3 space-y-3">
                {relatedEvents.map(({ event, location }) => (
                  <div
                    key={event.id}
                    className="rounded-lg border border-border bg-surface p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="outline">
                        {hiringEventTypeLabels[event.eventType]}
                      </Badge>
                      <span className="text-xs tabular-nums text-foreground-subtle">
                        {formatDateTimeIST(event.startsAt)}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-foreground">
                      {event.title}
                    </h3>
                    <p className="mt-1 text-xs text-foreground-muted">
                      {location?.city ?? "Location TBD"}
                      {event.venueDetails ? ` · ${event.venueDetails}` : ""}
                    </p>
                    {event.notes ? (
                      <p className="mt-2 text-xs text-foreground-subtle">
                        {event.notes}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Other Known Sources & Provenance */}
          <section aria-labelledby="sources-heading" className="border-t border-border pt-7">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="sources-heading"
                className="scroll-mt-24 text-lg font-semibold tracking-[-0.02em] text-foreground"
              >
                Source Attribution & Provenance
              </h2>
              <Badge variant="neutral" className="tabular-nums">
                <Layers className="h-3 w-3" aria-hidden="true" />
                {sourceReferences.length} known source
                {sourceReferences.length === 1 ? "" : "s"}
              </Badge>
            </div>
            <p className="mt-1.5 text-sm text-foreground-muted">
              Original discovery source and official application link.
            </p>

            <div className="mt-4 divide-y divide-border rounded-lg border border-border bg-surface">
              {sourceReferences.length === 0 ? (
                <p className="p-4 text-sm italic text-foreground-subtle">
                  No source references attached yet.
                </p>
              ) : (
                sourceReferences.map((ref) => {
                  const refIsExample = isReservedExampleUrl(ref.sourceUrl);
                  const refApplyIsExample = isReservedExampleUrl(ref.applicationUrl);
                  const refApplyDiffers =
                    Boolean(ref.applicationUrl) &&
                    ref.applicationUrl !== ref.sourceUrl;
                  return (
                    <div
                      key={ref.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-foreground">
                            {ref.source.name}
                          </span>
                          {ref.isPrimary ? (
                            <Badge variant="accent">Primary source</Badge>
                          ) : (
                            <Badge variant="neutral">Also seen on</Badge>
                          )}
                          <span className="text-[11px] text-foreground-subtle">
                            {accessMethodLabels[ref.source.accessMethod]}
                          </span>
                        </div>
                        <p className="mt-1 text-xs tabular-nums text-foreground-subtle">
                          {ref.sourcePostedAt
                            ? `Posted ${formatDateIST(ref.sourcePostedAt)} · `
                            : ""}
                          Discovered {formatDateIST(ref.discoveredAt)} · Last
                          verified {formatDateIST(ref.lastVerifiedAt)}
                          {ref.externalJobId ? (
                            <>
                              {" · "}
                              <span className="whitespace-nowrap">
                                Ref ID: {ref.externalJobId}
                              </span>
                            </>
                          ) : null}
                        </p>
                        {ref.notes ? (
                          <p className="mt-1 text-xs text-foreground-muted">
                            {ref.notes}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-3">
                        {refIsExample ? (
                          <span className="font-mono text-xs text-foreground-subtle">
                            {getHostnameLabel(ref.sourceUrl)} (inactive sample)
                          </span>
                        ) : isSafeExternalUrl(ref.sourceUrl) ? (
                          <a
                            href={ref.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-foreground-muted hover:text-foreground hover:underline"
                          >
                            <span>View source</span>
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        ) : null}

                        {refApplyDiffers &&
                        !isClosedOrExpired &&
                        !refApplyIsExample &&
                        isSafeExternalUrl(ref.applicationUrl) ? (
                          <a
                            href={ref.applicationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                          >
                            <span>Official apply</span>
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {secondaryRefs.length > 0 ? (
              <p className="mt-2 text-xs text-foreground-subtle">
                Consolidated {secondaryRefs.length} additional source reference
                {secondaryRefs.length === 1 ? "" : "s"} into this unified
                listing.
              </p>
            ) : null}

            {statusHistory.length > 0 ? (
              <div className="mt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
                  Status History
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs text-foreground-muted">
                  {statusHistory.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums"
                    >
                      <span className="font-mono text-foreground-subtle">
                        {formatDateIST(entry.changedAt)}
                      </span>
                      <span>
                        {entry.fromStatus
                          ? `${statusLabels[entry.fromStatus]} → ${statusLabels[entry.toStatus]}`
                          : `Set to ${statusLabels[entry.toStatus]}`}
                      </span>
                      {entry.reason ? (
                        <span className="text-foreground-subtle">
                          ({entry.reason})
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </div>

        {/* Sticky Sidebar: Action Card + Structured Metadata */}
        <aside className="space-y-5 lg:col-span-4">
          <div className="lg:sticky lg:top-22 space-y-5">
            {/* Official Application Destination Card */}
            <div className="rounded-lg border border-border-strong bg-surface p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-foreground-subtle">
                    Compensation
                  </p>
                  <p
                    className={`mt-1 text-xl font-semibold tabular-nums ${
                      compUndisclosed
                        ? "text-base font-normal italic text-foreground-subtle"
                        : "text-foreground"
                    }`}
                  >
                    {compensationText}
                  </p>
                </div>
                {opportunity.vacancyCount !== null ? (
                  <div className="text-right">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-foreground-subtle">
                      Vacancies
                    </p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
                      {opportunity.vacancyCount}
                    </p>
                  </div>
                ) : null}
              </div>

              {opportunity.compensation.notes ? (
                <p className="mt-1.5 text-xs text-foreground-subtle">
                  {opportunity.compensation.notes}
                </p>
              ) : null}

              {opportunity.compensation.fixedPayInr != null ||
              opportunity.compensation.variablePayInr != null ? (
                <dl className="mt-3 grid grid-cols-2 gap-2 rounded-md border border-border bg-surface-muted/60 p-2.5 text-xs">
                  {opportunity.compensation.fixedPayInr != null ? (
                    <div>
                      <dt className="text-foreground-subtle">Fixed pay</dt>
                      <dd className="font-semibold tabular-nums text-foreground">
                        ₹{inrFormatter.format(opportunity.compensation.fixedPayInr)}
                      </dd>
                    </div>
                  ) : null}
                  {opportunity.compensation.variablePayInr != null ? (
                    <div>
                      <dt className="text-foreground-subtle">Variable pay</dt>
                      <dd className="font-semibold tabular-nums text-foreground">
                        ₹{inrFormatter.format(opportunity.compensation.variablePayInr)}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}

              <div className="mt-5">
                {isClosedOrExpired ? (
                  <div className="space-y-2">
                    <Button type="button" variant="outline" size="lg" className="w-full" disabled>
                      <span>
                        {opportunity.status === "closed"
                          ? "Applications closed"
                          : opportunity.status === "archived"
                            ? "Listing archived"
                            : "Deadline passed"}
                      </span>
                    </Button>
                    {safeOfficialUrl && !isExampleDestination ? (
                      <p className="text-center text-[11px] text-foreground-subtle">
                        <a
                          href={safeOfficialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground"
                        >
                          <span>Check original notice on {officialHostLabel}</span>
                          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </p>
                    ) : null}
                  </div>
                ) : safeOfficialUrl && !isExampleDestination ? (
                  <div className="space-y-2">
                    <Button asChild size="lg" className="w-full">
                      <a
                        href={safeOfficialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span>Open official application</span>
                        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      </a>
                    </Button>
                    <p className="text-center text-[11px] text-foreground-subtle">
                      Destination:{" "}
                      <span className="font-mono text-foreground-muted">
                        {officialHostLabel}
                      </span>
                      {applyDiffersFromPrimarySource && primaryRef
                        ? ` (discovered via ${primaryRef.source.name})`
                        : ""}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Button type="button" variant="outline" size="lg" className="w-full" disabled>
                      <span>Official application link (sample)</span>
                    </Button>
                    <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-warning">
                      <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>
                        Sample preview link (
                        <span className="font-mono">
                          {officialHostLabel}
                        </span>
                        ). Published listings open the official application
                        page directly.
                      </span>
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-start gap-2 rounded-md border border-border bg-surface-muted p-3 text-xs leading-relaxed text-foreground-muted">
                <ShieldAlert
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground-subtle"
                  aria-hidden="true"
                />
                <span>
                  Applications happen directly on the original destination.
                  Verify eligibility, fees, and dates before submitting.
                </span>
              </div>
            </div>

            {/* Structured Opportunity Facts */}
            <div className="rounded-lg border border-border bg-surface p-5">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-foreground">
                Opportunity Details
              </h2>
              <dl className="divide-y divide-border">
                <MetadataRow
                  icon={<MapPin className="h-4 w-4" aria-hidden="true" />}
                  label="Location"
                  value={locationDisplay}
                />
                <MetadataRow
                  icon={<Briefcase className="h-4 w-4" aria-hidden="true" />}
                  label="Employment & Mode"
                  value={`${employmentTypeLabels[opportunity.employmentType]} · ${workModeLabels[opportunity.workMode]}`}
                />
                <MetadataRow
                  icon={<Wallet className="h-4 w-4" aria-hidden="true" />}
                  label="Experience"
                  value={formatExperienceRange(
                    opportunity.experienceBand,
                    opportunity.minExperienceYears,
                    opportunity.maxExperienceYears
                  )}
                />
                <MetadataRow
                  icon={<GraduationCap className="h-4 w-4" aria-hidden="true" />}
                  label="Graduation Batch"
                  value={formatBatches(opportunity.graduationBatches)}
                  muted={
                    !opportunity.graduationBatches ||
                    opportunity.graduationBatches.length === 0
                  }
                />
                <MetadataRow
                  icon={<CalendarClock className="h-4 w-4" aria-hidden="true" />}
                  label="Application Deadline"
                  value={
                    opportunity.applicationDeadline
                      ? formatDateTimeIST(opportunity.applicationDeadline)
                      : "Rolling / not specified"
                  }
                  muted={!opportunity.applicationDeadline}
                />
                <MetadataRow
                  icon={<Building2 className="h-4 w-4" aria-hidden="true" />}
                  label="Original Source"
                  value={primaryRef?.source.name ?? "Not specified"}
                  muted={!primaryRef}
                />
                {opportunity.originalPostedAt ? (
                  <MetadataRow
                    icon={<Calendar className="h-4 w-4" aria-hidden="true" />}
                    label="Posted on Source"
                    value={
                      <span className="tabular-nums">
                        {formatDateIST(opportunity.originalPostedAt)}
                      </span>
                    }
                  />
                ) : null}
                <MetadataRow
                  icon={<Calendar className="h-4 w-4" aria-hidden="true" />}
                  label="First Discovered"
                  value={
                    <span className="tabular-nums">
                      {formatDateIST(opportunity.firstDiscoveredAt)}
                    </span>
                  }
                />
                <MetadataRow
                  icon={
                    needsReverification ? (
                      <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
                    ) : (
                      <Clock className="h-4 w-4" aria-hidden="true" />
                    )
                  }
                  label="Last Verified"
                  value={
                    <span
                      className={`tabular-nums ${
                        needsReverification ? "text-warning" : ""
                      }`}
                    >
                      {formatDateIST(opportunity.lastVerifiedAt)}
                      {needsReverification ? " (re-check pending)" : ""}
                    </span>
                  }
                />
              </dl>
            </div>
          </div>
        </aside>
      </div>

      {/* Similar Opportunities */}
      {similarOpportunities.length > 0 ? (
        <section
          aria-labelledby="similar-heading"
          className="mt-14 border-t border-border pt-10"
        >
          <h2
            id="similar-heading"
            className="text-xl font-semibold tracking-[-0.025em] text-foreground"
          >
            Similar opportunities
          </h2>
          <p className="mt-1 text-sm text-foreground-muted">
            Related openings in the same category or hiring format.
          </p>
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {similarOpportunities.map((item) => (
              <JobCard key={item.id} item={item} compact />
            ))}
          </div>
        </section>
      ) : null}
      {/* Mobile sticky bottom action bar */}
      <div className="no-print fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-border-strong bg-background/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-wider text-foreground-subtle">
            {isClosedOrExpired
              ? effectiveStatusLabel
              : deadlineUrgency === "urgent" && opportunity.applicationDeadline
                ? `Closes ${formatDateIST(opportunity.applicationDeadline)}`
                : "Compensation"}
          </p>
          <p
            className={`truncate text-sm font-semibold tabular-nums ${
              isClosedOrExpired
                ? "text-danger"
                : compUndisclosed
                  ? "font-normal italic text-foreground-subtle"
                  : "text-foreground"
            }`}
          >
            {isClosedOrExpired ? "Applications unavailable" : compensationText}
          </p>
        </div>
        {isClosedOrExpired ? (
          <Button asChild variant="outline" size="sm" className="h-9 shrink-0">
            <a href="#sources-heading">View status</a>
          </Button>
        ) : safeOfficialUrl && !isExampleDestination ? (
          <Button asChild size="sm" className="h-9 shrink-0">
            <a href={safeOfficialUrl} target="_blank" rel="noopener noreferrer">
              <span>Apply on portal</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </Button>
        ) : (
          <Button asChild variant="outline" size="sm" className="h-9 shrink-0">
            <a href="#sources-heading">Sources &amp; status</a>
          </Button>
        )}
      </div>
    </div>
  );
}
