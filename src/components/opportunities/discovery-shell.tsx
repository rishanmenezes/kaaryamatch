"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  ExternalLink,
  GraduationCap,
  LayoutGrid,
  Link2,
  List,
  MapPin,
  PanelRightOpen,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type {
  Category,
  EmploymentType,
  JobSource,
  Location,
  OpportunityCardView,
  PaginatedResult,
} from "@/types/domain";
import {
  buildOpportunitySearchParams,
  compensationBandLabels,
  countActiveFilters,
  createEmptyOpportunityQuery,
  experienceFilterLabels,
  postedWithinLabels,
  SORT_OPTIONS,
  sortOptionLabels,
  type OpportunityQuery,
  type SortOption,
} from "@/lib/filters";
import {
  employmentTypeLabels,
  formatBatches,
  formatCompensation,
  formatDateIST,
  formatExperienceRange,
  statusLabels,
  workModeLabels,
} from "@/lib/formatters";
import { cn, isSafeExternalUrl } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AppSelect } from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { EmptyState } from "@/components/shared/empty-state";
import { CompanyLogo } from "@/components/shared/company-logo";
import { JobCard } from "@/components/opportunities/job-card";
import { JobCardActions } from "@/components/opportunities/job-card-actions";
import { JobFilters } from "@/components/opportunities/job-filters";
import { SaveSearchButton } from "@/components/opportunities/save-search-button";
import {
  LocationFilterPopover,
  type ActiveNearbyLocation,
} from "@/components/opportunities/location-filter-popover";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import type { NearbyRadiusKm } from "@/lib/geo/distance";
import {
  PERSONALIZED_MODES,
  type PersonalizedMode,
} from "@/lib/candidate/preferences";
import {
  cardViewToMatchInput,
  evaluateOpportunityMatch,
  type OpportunityMatchEvaluation,
} from "@/lib/candidate/matching-engine";
import type { FullCatalogMatchSummary } from "@/lib/candidate/catalog-matcher";

type ViewMode = "cards" | "list" | "split";

interface DiscoveryShellProps {
  basePath: string;
  title: string;
  description: string;
  result: PaginatedResult<OpportunityCardView>;
  query: OpportunityQuery;
  locations: Location[];
  sources: JobSource[];
  categories: Category[];
  lockedEmploymentTypes?: EmploymentType[];
  emptyState?: {
    title: string;
    description: string;
    actionLabel: string;
    actionHref: string;
    secondaryLabel?: string;
    secondaryHref?: string;
  };
}

function SplitPreviewPane({ item }: { item: OpportunityCardView }) {
  const locationText =
    item.locations.length > 0
      ? item.locations.map((l) => `${l.city} (${l.state})`).join(", ")
      : "Not specified";

  return (
    <div className="sticky top-22 rounded-xl border border-border-strong bg-surface p-5 surface-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <CompanyLogo
            name={item.company.name}
            logoUrl={item.company.logoUrl}
            size="md"
          />
          <div className="min-w-0">
            <Link
              href={`/companies/${item.company.slug}`}
              className="truncate text-xs font-semibold text-foreground-muted hover:text-accent hover:underline"
            >
              {item.company.name}
            </Link>
            <p className="truncate text-[11px] text-foreground-subtle">
              {item.company.industry}
            </p>
          </div>
        </div>
        <JobCardActions item={item} />
      </div>

      <h2 className="mt-4 text-lg font-semibold leading-snug tracking-[-0.02em] text-foreground">
        {item.title}
      </h2>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <Badge
          variant={
            item.status === "closing_soon"
              ? "warning"
              : item.status === "closed"
                ? "neutral"
                : "accent"
          }
        >
          {statusLabels[item.status]}
        </Badge>
        <Badge variant="outline">
          {employmentTypeLabels[item.employmentType]}
        </Badge>
        <Badge variant="neutral">{workModeLabels[item.workMode]}</Badge>
        {item.needsReverification ? (
          <Badge variant="warning" className="gap-1">
            <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
            <span>Re-check pending</span>
          </Badge>
        ) : null}
      </div>

      <div className="mt-4 rounded-lg border border-border bg-surface-muted/60 p-3.5">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-foreground-subtle">
          Disclosed compensation
        </p>
        <p
          className={cn(
            "mt-0.5 text-base font-semibold tabular-nums",
            item.compensation.kind === "undisclosed"
              ? "text-sm font-normal italic text-foreground-subtle"
              : "text-foreground"
          )}
        >
          {formatCompensation(item.compensation)}
        </p>
      </div>

      <dl className="mt-4 space-y-2.5 text-xs">
        <div className="flex items-start gap-2.5 text-foreground-muted">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground-subtle" />
          <span>{locationText}</span>
        </div>
        <div className="flex items-center gap-2.5 text-foreground-muted">
          <Briefcase className="h-3.5 w-3.5 shrink-0 text-foreground-subtle" />
          <span className="tabular-nums">
            {formatExperienceRange(
              item.experienceBand,
              item.minExperienceYears,
              item.maxExperienceYears
            )}
          </span>
        </div>
        {item.graduationBatches && item.graduationBatches.length > 0 ? (
          <div className="flex items-center gap-2.5 text-foreground-muted">
            <GraduationCap className="h-3.5 w-3.5 shrink-0 text-foreground-subtle" />
            <span className="tabular-nums">
              Batch {formatBatches(item.graduationBatches)}
            </span>
          </div>
        ) : null}
        <div className="flex items-center gap-2.5 text-foreground-muted">
          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-foreground-subtle" />
          <span className="tabular-nums">
            {item.applicationDeadline
              ? `Closes ${formatDateIST(item.applicationDeadline)}`
              : "Deadline not specified"}
          </span>
        </div>
        {item.originalPostedAt ? (
          <div className="flex items-center gap-2.5 text-foreground-muted">
            <Clock className="h-3.5 w-3.5 shrink-0 text-foreground-subtle" />
            <span className="tabular-nums">
              Original posted {formatDateIST(item.originalPostedAt)}
            </span>
          </div>
        ) : null}
        <div className="flex items-center gap-2.5 text-foreground-muted">
          <Clock className="h-3.5 w-3.5 shrink-0 text-foreground-subtle" />
          <span className="tabular-nums">
            First discovered {formatDateIST(item.firstDiscoveredAt)}
          </span>
        </div>
        <div className="flex items-center gap-2.5 text-foreground-muted">
          <CheckCircle2
            className={cn(
              "h-3.5 w-3.5 shrink-0",
              item.needsReverification ? "text-warning" : "text-accent"
            )}
          />
          <span className="tabular-nums">
            Last verified {formatDateIST(item.lastVerifiedAt)}
          </span>
        </div>
      </dl>

      <div className="mt-4 border-t border-border pt-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
          Overview
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-foreground-muted">
          {item.summary}
        </p>
      </div>

      {item.requiredSkills.length > 0 ? (
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
            Key skills
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {item.requiredSkills.map((sk) => (
              <span
                key={sk.id}
                className="rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-foreground-muted"
              >
                {sk.name}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {item.sourceLinks && item.sourceLinks.length > 0 ? (
        <div className="mt-4 border-t border-border pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
            Attributed sources ({item.sourceLinks.length})
          </p>
          <ul className="mt-2 space-y-1.5">
            {item.sourceLinks.map((ref) => {
              const safeSource = isSafeExternalUrl(ref.sourceUrl)
                ? ref.sourceUrl
                : null;
              const safeApply = isSafeExternalUrl(ref.applicationUrl)
                ? ref.applicationUrl
                : null;
              return (
                <li
                  key={ref.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface-muted/40 px-2.5 py-1.5 text-xs"
                >
                  <span className="flex min-w-0 items-center gap-1.5 text-foreground-muted">
                    <Link2 className="h-3 w-3 shrink-0 text-foreground-subtle" />
                    <span className="truncate">{ref.sourceName}</span>
                    {ref.isPrimary ? (
                      <Badge variant="outline" className="px-1 py-0 text-[9px]">
                        Primary
                      </Badge>
                    ) : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {safeSource ? (
                      <a
                        href={safeSource}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-foreground-muted hover:text-foreground hover:underline"
                      >
                        Source
                        <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                      </a>
                    ) : null}
                    {safeApply && safeApply !== safeSource ? (
                      <a
                        href={safeApply}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-accent hover:underline"
                      >
                        Apply
                        <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                      </a>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="mt-5 border-t border-border pt-4 flex flex-col gap-2">
        {isSafeExternalUrl(
          item.officialApplicationUrl ?? item.primarySource?.applicationUrl
        ) ? (
          <Button asChild variant="outline" size="default" className="w-full">
            <a
              href={
                (item.officialApplicationUrl ??
                  item.primarySource?.applicationUrl) as string
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>Official employer application</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </Button>
        ) : null}
        <Button asChild size="lg" className="w-full">
          <Link href={`/opportunities/${item.slug}`}>
            <span>View full eligibility &amp; audit trail</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

function getPaginationWindow(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

export function DiscoveryShell({
  basePath,
  title,
  description,
  result,
  query,
  locations,
  sources,
  categories,
  lockedEmploymentTypes,
  emptyState,
}: DiscoveryShellProps) {
  const router = useRouter();
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<ViewMode>("cards");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [personalizedMode, setPersonalizedMode] =
    React.useState<PersonalizedMode>("all");
  const [matchPage, setMatchPage] = React.useState(1);
  const [matchLoading, setMatchLoading] = React.useState(false);
  const [matchError, setMatchError] = React.useState<string | null>(null);
  const [fullMatchResult, setFullMatchResult] = React.useState<{
    items: OpportunityCardView[];
    evaluationsById: Record<string, OpportunityMatchEvaluation>;
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    summary: FullCatalogMatchSummary;
  } | null>(null);
  // Ephemeral nearby-location state (never saved to storage, cookies, or URLs)
  const [nearbyLocation, setNearbyLocation] =
    React.useState<ActiveNearbyLocation | null>(null);
  const [nearbySort, setNearbySort] = React.useState<
    "distance" | "recent" | "deadline" | "compensation_high" | "verified"
  >("distance");
  const [nearbyPage, setNearbyPage] = React.useState(1);
  const [nearbyLoading, setNearbyLoading] = React.useState(false);
  const [nearbyError, setNearbyError] = React.useState<string | null>(null);
  const [nearbyResult, setNearbyResult] = React.useState<{
    nearby: PaginatedResult<OpportunityCardView>;
    remote: { items: OpportunityCardView[]; total: number };
    radiusKm: NearbyRadiusKm;
    missingCoordsCount: number;
    unavailableReason?: string | null;
  } | null>(null);
  const { candidatePreferences, hasPreferences, setPreferencesOpen } =
    useCandidateWorkspace();

  const isNearbyActive = nearbyLocation !== null;
  const isPersonalizedActive = !isNearbyActive && hasPreferences && personalizedMode !== "all";
  const queryParamsObj = React.useMemo(() => {
    const sp = buildOpportunitySearchParams(query, lockedEmploymentTypes);
    const out: Record<string, string> = {};
    for (const [k, v] of sp.entries()) {
      if (k !== "page") out[k] = v;
    }
    return out;
  }, [query, lockedEmploymentTypes]);
  const queryKey = React.useMemo(() => JSON.stringify(queryParamsObj), [queryParamsObj]);

  // Execute ephemeral POST nearby search (never sends GPS in URL params or storage).
  React.useEffect(() => {
    if (!nearbyLocation) return;

    const controller = new AbortController();
    let cancelled = false;
    const timeoutId = window.setTimeout(async () => {
      setNearbyLoading(true);
      setNearbyError(null);
      try {
        const res = await fetch("/api/opportunities/nearby", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          signal: controller.signal,
          body: JSON.stringify({
            lat: nearbyLocation.lat,
            lon: nearbyLocation.lon,
            radiusKm: nearbyLocation.radiusKm,
            sort: nearbySort,
            page: nearbyPage,
            pageSize: query.pageSize,
            lockedEmploymentTypes,
            query: queryParamsObj,
          }),
        });
        if (!res.ok) {
          throw new Error("Nearby search failed");
        }
        const json = (await res.json()) as {
          nearby: PaginatedResult<OpportunityCardView>;
          remote: { items: OpportunityCardView[]; total: number };
          radiusKm: NearbyRadiusKm;
          missingCoordsCount: number;
          unavailableReason?: string | null;
        };
        if (!cancelled) {
          setNearbyResult(json);
          setNearbyLoading(false);
        }
      } catch (err) {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) {
          return;
        }
        setNearbyResult(null);
        setNearbyError(
          "Could not load nearby opportunities right now. Try clearing Location to search all India."
        );
        setNearbyLoading(false);
      }
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    nearbyLocation,
    nearbySort,
    nearbyPage,
    query.pageSize,
    lockedEmploymentTypes,
    queryKey,
    queryParamsObj,
  ]);

  // Execute ephemeral POST full-database matching when a personalized mode is active.
  // Never puts private preferences in URL params, never caches, never persists server-side.
  React.useEffect(() => {
    if (!isPersonalizedActive) return;

    const controller = new AbortController();
    let cancelled = false;
    const timeoutId = window.setTimeout(async () => {
      setMatchLoading(true);
      setMatchError(null);
      try {
        const res = await fetch("/api/opportunities/match", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          signal: controller.signal,
          body: JSON.stringify({
            preferences: candidatePreferences,
            mode: personalizedMode,
            page: matchPage,
            pageSize: query.pageSize,
            lockedEmploymentTypes,
            query: queryParamsObj,
          }),
        });
        if (!res.ok) {
          throw new Error("Unable to run full-database match.");
        }
        const json = (await res.json()) as {
          items: OpportunityCardView[];
          evaluationsById: Record<string, OpportunityMatchEvaluation>;
          page: number;
          pageSize: number;
          total: number;
          totalPages: number;
          summary: FullCatalogMatchSummary;
        };
        if (!cancelled) {
          setFullMatchResult(json);
          setMatchLoading(false);
        }
      } catch (err) {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) {
          return;
        }
        setFullMatchResult(null);
        setMatchError(
          "Full-database matching is temporarily unavailable — showing matches within the current page only."
        );
        setMatchLoading(false);
      }
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    isPersonalizedActive,
    candidatePreferences,
    personalizedMode,
    matchPage,
    query.pageSize,
    lockedEmploymentTypes,
    queryKey,
    queryParamsObj,
  ]);

  // Local current-page fallback ONLY when full-database POST fails
  const fallbackPageMatches = React.useMemo(() => {
    if (!isPersonalizedActive || !matchError) return null;
    const evaluated = result.items.map((item) => ({
      item,
      match: evaluateOpportunityMatch(
        candidatePreferences,
        cardViewToMatchInput(item)
      ),
    }));
    let filtered = evaluated;
    if (personalizedMode === "likely_eligible") {
      filtered = evaluated.filter((e) => e.match.eligibilityStatus === "likely_eligible");
    } else if (personalizedMode === "potential_match") {
      filtered = evaluated.filter((e) => e.match.eligibilityStatus === "potential_match");
    } else if (personalizedMode === "matching" || personalizedMode === "recent_matching") {
      filtered = evaluated.filter((e) => e.match.eligibilityStatus !== "does_not_match");
    } else if (personalizedMode === "deadlines_matching") {
      filtered = evaluated.filter(
        (e) =>
          e.match.eligibilityStatus !== "does_not_match" &&
          Boolean(e.item.applicationDeadline)
      );
    }
    return filtered;
  }, [isPersonalizedActive, matchError, result.items, candidatePreferences, personalizedMode]);

  const usingFullMatch = isPersonalizedActive && !matchError && fullMatchResult !== null;

  const displayedItems = React.useMemo(() => {
    if (!isPersonalizedActive) return result.items;
    if (usingFullMatch) return fullMatchResult.items;
    if (fallbackPageMatches) return fallbackPageMatches.map((e) => e.item);
    return [];
  }, [isPersonalizedActive, result.items, usingFullMatch, fullMatchResult, fallbackPageMatches]);

  const activePage = usingFullMatch ? fullMatchResult.page : result.page;
  const activePageSize = usingFullMatch ? fullMatchResult.pageSize : result.pageSize;
  const activeTotal = usingFullMatch
    ? fullMatchResult.total
    : fallbackPageMatches
      ? fallbackPageMatches.length
      : result.total;
  const activeTotalPages = usingFullMatch
    ? fullMatchResult.totalPages
    : fallbackPageMatches
      ? 1
      : result.totalPages;

  function handleSelectPersonalizedMode(nextMode: PersonalizedMode) {
    setPersonalizedMode(nextMode);
    setMatchPage(1);
    if (nextMode === "all") {
      setFullMatchResult(null);
      setMatchError(null);
    }
  }

  function handlePageChange(nextPage: number) {
    if (usingFullMatch) {
      setMatchPage(nextPage);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    handleUpdate({ page: nextPage });
  }

  const hasLockedType = Boolean(
    lockedEmploymentTypes && lockedEmploymentTypes.length > 0
  );
  const activeFilterCount = countActiveFilters(query, hasLockedType);

  const activePreviewItem = React.useMemo(() => {
    if (displayedItems.length === 0) return null;
    return (
      displayedItems.find((i) => i.id === selectedId) ?? displayedItems[0] ?? null
    );
  }, [displayedItems, selectedId]);

  const [prevResetDeps, setPrevResetDeps] = React.useState({
    queryKey,
    prefs: candidatePreferences,
  });
  if (
    prevResetDeps.queryKey !== queryKey ||
    prevResetDeps.prefs !== candidatePreferences
  ) {
    setPrevResetDeps({ queryKey, prefs: candidatePreferences });
    if (matchPage !== 1) setMatchPage(1);
    if (nearbyPage !== 1) setNearbyPage(1);
  }

  function navigateWithQuery(nextQuery: OpportunityQuery) {
    const params = buildOpportunitySearchParams(nextQuery, lockedEmploymentTypes);
    const qs = params.toString();
    router.push(qs ? `${basePath}?${qs}` : basePath);
  }

  function handleUpdate(patch: Partial<OpportunityQuery>) {
    navigateWithQuery({ ...query, ...patch });
  }

  function handleClearNearby() {
    setNearbyLocation(null);
    setNearbyResult(null);
    setNearbyError(null);
    setNearbyPage(1);
    setNearbySort("distance");
  }

  function handleReset() {
    handleClearNearby();
    navigateWithQuery(
      createEmptyOpportunityQuery(query.pageSize, lockedEmploymentTypes)
    );
  }

  function handleSearchSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nextValue = searchInputRef.current?.value ?? "";
    const trimmed = nextValue.trim();
    const nextSort: SortOption = trimmed
      ? query.sort === "recent"
        ? "relevance"
        : query.sort
      : query.sort === "relevance"
        ? "recent"
        : query.sort;
    handleUpdate({ q: trimmed, sort: nextSort, page: 1 });
  }

  const locationLabelMap = React.useMemo(
    () => new Map(locations.map((l) => [l.slug, l.city])),
    [locations]
  );
  const sourceLabelMap = React.useMemo(
    () => new Map(sources.map((s) => [s.slug, s.name])),
    [sources]
  );

  const activeChips: { key: string; label: string; onRemove: () => void }[] = [];
  if (query.q) {
    activeChips.push({
      key: `q-${query.q}`,
      label: `Search: "${query.q}"`,
      onRemove: () =>
        handleUpdate({
          q: "",
          sort: query.sort === "relevance" ? "recent" : query.sort,
          page: 1,
        }),
    });
  }
  if (query.postedWithin) {
    activeChips.push({
      key: `pw-${query.postedWithin}`,
      label: postedWithinLabels[query.postedWithin],
      onRemove: () => handleUpdate({ postedWithin: "", page: 1 }),
    });
  }
  query.workModes.forEach((mode) =>
    activeChips.push({
      key: `wm-${mode}`,
      label: mode === "remote" ? "Remote (India)" : workModeLabels[mode],
      onRemove: () =>
        handleUpdate({
          workModes: query.workModes.filter((m) => m !== mode),
          page: 1,
        }),
    })
  );
  if (query.experience) {
    activeChips.push({
      key: `exp-${query.experience}`,
      label: experienceFilterLabels[query.experience],
      onRemove: () => handleUpdate({ experience: "", page: 1 }),
    });
  }
  if (!hasLockedType) {
    query.employmentTypes.forEach((type) =>
      activeChips.push({
        key: `et-${type}`,
        label: employmentTypeLabels[type],
        onRemove: () =>
          handleUpdate({
            employmentTypes: query.employmentTypes.filter((t) => t !== type),
            page: 1,
          }),
      })
    );
  }
  if (query.compensation !== "any") {
    activeChips.push({
      key: `comp-${query.compensation}`,
      label: compensationBandLabels[query.compensation],
      onRemove: () => handleUpdate({ compensation: "any", page: 1 }),
    });
  }
  if (query.ctcMinLpa !== null || query.ctcMaxLpa !== null) {
    const rangeLabel =
      query.ctcMinLpa !== null && query.ctcMaxLpa !== null
        ? `CTC ₹${query.ctcMinLpa}–${query.ctcMaxLpa} LPA`
        : query.ctcMinLpa !== null
          ? `CTC ≥ ₹${query.ctcMinLpa} LPA`
          : `CTC ≤ ₹${query.ctcMaxLpa} LPA`;
    activeChips.push({
      key: "ctc-range",
      label: rangeLabel,
      onRemove: () =>
        handleUpdate({ ctcMinLpa: null, ctcMaxLpa: null, page: 1 }),
    });
  }
  query.states.forEach((st) =>
    activeChips.push({
      key: `st-${st}`,
      label: st === "Pan-India" ? "Remote within India" : st,
      onRemove: () =>
        handleUpdate({
          states: query.states.filter((s) => s !== st),
          page: 1,
        }),
    })
  );
  query.locations.forEach((slug) =>
    activeChips.push({
      key: `loc-${slug}`,
      label: locationLabelMap.get(slug) ?? slug,
      onRemove: () =>
        handleUpdate({
          locations: query.locations.filter((l) => l !== slug),
          page: 1,
        }),
    })
  );
  query.batches.forEach((batch) =>
    activeChips.push({
      key: `batch-${batch}`,
      label: `Batch ${batch}`,
      onRemove: () =>
        handleUpdate({
          batches: query.batches.filter((b) => b !== batch),
          page: 1,
        }),
    })
  );
  query.education.forEach((edu) =>
    activeChips.push({
      key: `edu-${edu}`,
      label: edu,
      onRemove: () =>
        handleUpdate({
          education: query.education.filter((e) => e !== edu),
          page: 1,
        }),
    })
  );
  query.branches.forEach((br) =>
    activeChips.push({
      key: `br-${br}`,
      label: `Branch: ${br}`,
      onRemove: () =>
        handleUpdate({
          branches: query.branches.filter((b) => b !== br),
          page: 1,
        }),
    })
  );
  if (query.hasAcademicCriteria) {
    activeChips.push({
      key: "academic-disclosed",
      label: "Academic criteria disclosed",
      onRemove: () => handleUpdate({ hasAcademicCriteria: false, page: 1 }),
    });
  }
  query.sources.forEach((slug) =>
    activeChips.push({
      key: `src-${slug}`,
      label: sourceLabelMap.get(slug) ?? slug,
      onRemove: () =>
        handleUpdate({
          sources: query.sources.filter((s) => s !== slug),
          page: 1,
        }),
    })
  );
  if (query.category) {
    const catName =
      categories.find((c) => c.slug === query.category)?.name ?? query.category;
    activeChips.push({
      key: `cat-${query.category}`,
      label: catName,
      onRemove: () => handleUpdate({ category: "", page: 1 }),
    });
  }

  // Concise one-click quick filter pills for rapid narrowing
  const quickFilters = [
    {
      label: "Remote",
      active: query.workModes.includes("remote"),
      onClick: () =>
        handleUpdate({
          workModes: query.workModes.includes("remote")
            ? query.workModes.filter((m) => m !== "remote")
            : [...query.workModes, "remote"],
          page: 1,
        }),
    },
    {
      label: "Fresher",
      active: query.experience === "fresher",
      onClick: () =>
        handleUpdate({
          experience: query.experience === "fresher" ? "" : "fresher",
          page: 1,
        }),
    },
    {
      label: "Last 7 days",
      active: query.postedWithin === "7d",
      onClick: () =>
        handleUpdate({
          postedWithin: query.postedWithin === "7d" ? "" : "7d",
          page: 1,
        }),
    },
    {
      label: "Deadline soonest",
      active: isNearbyActive ? nearbySort === "deadline" : query.sort === "deadline",
      onClick: () => {
        if (isNearbyActive) {
          setNearbySort(nearbySort === "deadline" ? "distance" : "deadline");
          setNearbyPage(1);
        } else {
          handleUpdate({
            sort: query.sort === "deadline" ? "recent" : "deadline",
            page: 1,
          });
        }
      },
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {/* Page header */}
      <div className="border-b border-border pb-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-foreground sm:text-3xl">
            {title}
          </h1>
        </div>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-foreground-muted">
          {description}
        </p>

        {/* Search + Controls Toolbar */}
        <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-center">
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-1 items-center gap-2"
            role="search"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-subtle"
                aria-hidden="true"
              />
              <label htmlFor="discovery-search" className="sr-only">
                Search by title, company, skill, or location
              </label>
              <input
                ref={searchInputRef}
                key={query.q}
                id="discovery-search"
                type="search"
                defaultValue={query.q}
                placeholder="Title, company, skill, or city..."
                className="h-10 w-full rounded-lg border border-border-strong bg-surface pl-10 pr-3 text-sm text-foreground placeholder:text-foreground-subtle focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
              />
            </div>
            <Button type="submit" size="default" className="rounded-lg">
              Search
            </Button>
          </form>

          <div className="flex min-w-0 flex-wrap items-center gap-2 xl:flex-nowrap">
            {/* Mobile / Split-View Filter Drawer */}
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className={cn(
                    "h-10 shrink-0 rounded-lg",
                    viewMode !== "split" && "lg:hidden"
                  )}
                >
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  <span>Filters</span>
                  {activeFilterCount > 0 ? (
                    <Badge variant="solid" className="ml-1 px-1.5 py-0 tabular-nums">
                      {activeFilterCount}
                    </Badge>
                  ) : null}
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="max-w-sm">
                <SheetHeader>
                  <SheetTitle>Filter opportunities</SheetTitle>
                  <SheetDescription>
                    Refine by date, location, experience, batch, branch, source, and pay.
                  </SheetDescription>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto p-5">
                  <JobFilters
                    query={query}
                    locations={locations}
                    sources={sources}
                    categories={categories}
                    lockedEmploymentTypes={lockedEmploymentTypes}
                    onUpdate={handleUpdate}
                    onReset={() => {
                      handleReset();
                      setDrawerOpen(false);
                    }}
                    idPrefix="drawer-filter"
                    hideHeading
                  />
                </div>
                <div className="border-t border-border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                  <Button
                    type="button"
                    className="h-10 w-full"
                    onClick={() => setDrawerOpen(false)}
                  >
                    {isNearbyActive
                      ? nearbyLoading
                        ? "Searching nearby…"
                        : nearbyResult
                          ? `View ${nearbyResult.nearby.total + nearbyResult.remote.total} result${nearbyResult.nearby.total + nearbyResult.remote.total === 1 ? "" : "s"}`
                          : "View results"
                      : `View ${activeTotal} result${activeTotal === 1 ? "" : "s"}`}
                  </Button>
                </div>
              </SheetContent>
            </Sheet>

            {/* Save search locally (public filters only) */}
            <LocationFilterPopover
              activeLocation={nearbyLocation}
              onApplyLocation={(loc) => {
                setPersonalizedMode("all");
                setFullMatchResult(null);
                setMatchError(null);
                setNearbyLocation(loc);
                setNearbyPage(1);
                setNearbySort("distance");
              }}
              onChangeRadius={(radiusKm) => {
                setNearbyLocation((prev) =>
                  prev ? { ...prev, radiusKm } : null
                );
                setNearbyPage(1);
              }}
              onClear={handleClearNearby}
            />

            <SaveSearchButton query={query} />

            {/* Sort control */}
            <div className="min-w-[148px] flex-1 sm:w-52 sm:flex-none">
              <AppSelect
                id="sort-select"
                aria-label="Sort opportunities"
                value={isNearbyActive ? nearbySort : query.sort}
                onValueChange={(val) => {
                  if (isNearbyActive) {
                    setNearbySort(
                      val as
                        | "distance"
                        | "recent"
                        | "deadline"
                        | "compensation_high"
                        | "verified"
                    );
                    setNearbyPage(1);
                  } else {
                    handleUpdate({ sort: val as SortOption, page: 1 });
                  }
                }}
                options={[
                  ...(isNearbyActive
                    ? [{ value: "distance", label: "Nearest distance" }]
                    : []),
                  ...SORT_OPTIONS.filter(
                    (opt) => !isNearbyActive || opt !== "relevance"
                  ).map((opt) => ({
                    value: opt,
                    label: sortOptionLabels[opt],
                  })),
                ]}
                align="end"
              />
            </div>

            {/* View mode switcher */}
            <div
              role="group"
              aria-label="Result view layout"
              className="hidden items-center rounded-lg border border-border-strong bg-surface p-0.5 sm:inline-flex"
            >
              <button
                type="button"
                aria-pressed={viewMode === "cards"}
                onClick={() => setViewMode("cards")}
                title="Cards view"
                aria-label="Cards view"
                className={cn(
                  "inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer",
                  viewMode === "cards"
                    ? "bg-muted text-foreground"
                    : "text-foreground-subtle hover:text-foreground"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                title="Compact list view"
                aria-label="Compact list view"
                className={cn(
                  "inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer",
                  viewMode === "list"
                    ? "bg-muted text-foreground"
                    : "text-foreground-subtle hover:text-foreground"
                )}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "split"}
                onClick={() => setViewMode("split")}
                title="Split master-detail view"
                aria-label="Split master-detail view"
                className={cn(
                  "hidden h-8 w-8 items-center justify-center rounded-md transition-colors xl:inline-flex cursor-pointer",
                  viewMode === "split"
                    ? "bg-muted text-foreground"
                    : "text-foreground-subtle hover:text-foreground"
                )}
              >
                <PanelRightOpen className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* One-click quick filter pill rail */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {quickFilters.map((qf) => (
            <button
              key={qf.label}
              type="button"
              aria-pressed={qf.active}
              onClick={qf.onClick}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                qf.active
                  ? "border-accent-border bg-accent-soft text-accent"
                  : "border-border bg-surface text-foreground-muted hover:border-border-strong hover:text-foreground"
              )}
            >
              {qf.label}
            </button>
          ))}
        </div>

        {/* Optional Personalized Eligibility Matching Bar */}
        <div className="mt-4 flex flex-col gap-2.5 rounded-lg border border-border bg-surface px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          {!hasPreferences ? (
            <>
              <div className="flex items-center gap-2 text-xs text-foreground-muted">
                <SlidersHorizontal
                  className="h-3.5 w-3.5 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span>
                  Set your degree, batch, and skills to check eligibility against
                  published roles.
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPreferencesOpen(true)}
                className="shrink-0"
              >
                Set My Fit
              </Button>
            </>
          ) : (
            <div className="flex w-full flex-col gap-2.5">
              <div className="flex w-full flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                  {PERSONALIZED_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={!isNearbyActive && personalizedMode === m.id}
                      onClick={() => {
                        if (isNearbyActive) handleClearNearby();
                        handleSelectPersonalizedMode(m.id);
                      }}
                      className={cn(
                        "shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                        personalizedMode === m.id
                          ? "border-accent-border bg-accent-soft text-accent"
                          : "border-border bg-surface-muted/40 text-foreground-muted hover:text-foreground"
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setPreferencesOpen(true)}
                  >
                    Edit fit
                  </Button>
                </div>
              </div>

              {isPersonalizedActive ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-[11px] text-foreground-muted">
                  {matchLoading ? (
                    <span>
                      Evaluating published opportunities against your local
                      preferences…
                    </span>
                  ) : matchError ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="warning">Current page only</Badge>
                      <span className="text-warning">{matchError}</span>
                    </div>
                  ) : fullMatchResult ? (
                    <div className="flex flex-wrap items-center gap-2 tabular-nums">
                      <Badge variant="accent">
                        {fullMatchResult.summary.scope === "full_database"
                          ? "Full-database match"
                          : "Filtered database match"}
                      </Badge>
                      <span>
                        Evaluated{" "}
                        <strong className="text-foreground">
                          {fullMatchResult.summary.totalEvaluated}
                        </strong>{" "}
                        of {fullMatchResult.summary.totalPublished} published{" "}
                        opportunities
                        {fullMatchResult.summary.truncated
                          ? " (first 2,500 evaluated — narrow search filters to refine)"
                          : ""}
                        : {fullMatchResult.summary.likelyEligibleCount} likely
                        eligible · {fullMatchResult.summary.potentialMatchCount}{" "}
                        potential match ·{" "}
                        {fullMatchResult.summary.doesNotMatchCount} check
                        requirement
                        {fullMatchResult.summary.incompleteEligibilityCount > 0
                          ? ` · ${fullMatchResult.summary.incompleteEligibilityCount} with incomplete eligibility info`
                          : ""}
                      </span>
                    </div>
                  ) : null}
                  <span className="text-foreground-subtle">
                    Processed in browser/session only
                  </span>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Active filter chips */}
        {activeChips.filter((c) => !isNearbyActive || (!c.key.startsWith("loc-") && !c.key.startsWith("st-"))).length > 0 ? (
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            {activeChips
              .filter((c) => !isNearbyActive || (!c.key.startsWith("loc-") && !c.key.startsWith("st-")))
              .map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border-strong bg-surface-muted px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted cursor-pointer sm:py-1"
              >
                <span className="truncate">{chip.label}</span>
                <X className="h-3 w-3 shrink-0 text-foreground-subtle" aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              onClick={handleReset}
              className="py-1 text-xs font-medium text-accent underline underline-offset-2 hover:text-accent-hover cursor-pointer"
            >
              Reset all
            </button>
          </div>
        ) : null}
      </div>

      {/* Main layout: sidebar + results (+ optional full-width split detail pane) */}
      <div className="mt-6 grid grid-cols-1 gap-7 lg:grid-cols-12">
        {viewMode !== "split" ? (
          <aside
            aria-label="Job filters"
            className="hidden lg:col-span-3 lg:block"
          >
            <div className="sticky top-22 rounded-xl border border-border bg-surface p-5">
              <JobFilters
                query={query}
                locations={locations}
                sources={sources}
                categories={categories}
                lockedEmploymentTypes={lockedEmploymentTypes}
                onUpdate={handleUpdate}
                onReset={handleReset}
                idPrefix="sidebar-filter"
              />
            </div>
          </aside>
        ) : null}

        <section
          aria-label="Search results"
          className={cn(
            "min-w-0",
            viewMode === "split" ? "lg:col-span-12" : "lg:col-span-9"
          )}
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-foreground-muted">
            <h2 className="sr-only">Matching opportunities</h2>
            <p className="tabular-nums font-medium">
              {isNearbyActive
                ? nearbyLoading
                  ? "Searching nearby…"
                  : nearbyResult
                    ? `${nearbyResult.nearby.total} nearby · ${nearbyResult.remote.total} remote across India`
                    : "Searching nearby…"
                : isPersonalizedActive && matchLoading
                  ? "Evaluating matches…"
                  : activeTotal === 0
                    ? "0 results"
                    : `Showing ${(activePage - 1) * activePageSize + 1}–${Math.min(
                        activePage * activePageSize,
                        activeTotal
                      )} of ${activeTotal} ${
                        activeTotal === 1 ? "opportunity" : "opportunities"
                      }`}
            </p>
            <p className="inline-flex items-center gap-1.5 text-foreground-subtle">
              <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save &amp; compare up to 3 roles</span>
            </p>
          </div>

          {isNearbyActive ? (
            <div className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent-border bg-accent-soft/45 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-foreground">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                  <span>
                    Showing results near{" "}
                    <strong>{nearbyLocation.label}</strong> within{" "}
                    <strong>{nearbyLocation.radiusKm} km</strong>
                    {nearbyLocation.precisionLevel === "city_center"
                      ? " (approx. city centre)"
                      : nearbyLocation.precisionLevel === "postal_code"
                        ? " (approx. PIN area)"
                        : ""}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleClearNearby}
                  className="font-medium text-accent hover:underline cursor-pointer"
                >
                  Search anywhere in India
                </button>
              </div>

              {nearbyLoading ? (
                <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-foreground-muted">
                  Finding nearby opportunities and remote roles across India…
                </div>
              ) : nearbyError ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface px-6 py-12 text-center">
                  <h2 className="text-base font-semibold text-foreground">
                    Nearby search unavailable
                  </h2>
                  <p className="mt-1.5 max-w-md text-sm text-foreground-muted">
                    {nearbyError}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    className="mt-4"
                    onClick={handleClearNearby}
                  >
                    Search anywhere in India
                  </Button>
                </div>
              ) : nearbyResult ? (
                <>
                  {/* Group 1: Nearby On-site & Hybrid Opportunities */}
                  <section aria-labelledby="nearby-heading" className="space-y-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2
                        id="nearby-heading"
                        className="text-base font-semibold tracking-[-0.015em] text-foreground"
                      >
                        Nearby opportunities{" "}
                        <span className="font-normal text-foreground-subtle tabular-nums">
                          ({nearbyResult.nearby.total})
                        </span>
                      </h2>
                      <span className="text-xs text-foreground-subtle">
                        On-site &amp; hybrid within {nearbyResult.radiusKm} km
                      </span>
                    </div>

                    {nearbyResult.unavailableReason ? (
                      <div className="rounded-lg border border-warning/40 bg-warning-soft/50 px-3.5 py-2.5 text-xs text-foreground">
                        {nearbyResult.unavailableReason}
                      </div>
                    ) : null}

                    {nearbyResult.nearby.items.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border-strong bg-surface p-6 text-center text-xs text-foreground-muted">
                        <p className="font-semibold text-foreground">
                          No on-site or hybrid opportunities within {nearbyResult.radiusKm} km
                        </p>
                        <p className="mt-1">
                          Try expanding the radius to 50 or 100 km, or explore remote
                          opportunities across India below.
                        </p>
                      </div>
                    ) : (
                      <div className={viewMode === "list" ? "space-y-2.5" : "space-y-3.5"}>
                        {nearbyResult.nearby.items.map((item) => (
                          <JobCard
                            key={item.id}
                            item={item}
                            layout={viewMode === "list" ? "row" : "card"}
                          />
                        ))}
                      </div>
                    )}

                    {nearbyResult.missingCoordsCount > 0 ? (
                      <p className="text-xs text-foreground-subtle">
                        {nearbyResult.missingCoordsCount} matching on-site/hybrid{" "}
                        {nearbyResult.missingCoordsCount === 1
                          ? "role does"
                          : "roles do"}{" "}
                        not have confirmed workplace coordinates yet — clear Location to view all India.
                      </p>
                    ) : null}

                    {nearbyResult.nearby.totalPages > 1 ? (
                      <nav
                        aria-label="Nearby pagination"
                        className="flex items-center justify-between border-t border-border pt-4"
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label="Previous nearby page"
                          disabled={nearbyResult.nearby.page <= 1}
                          onClick={() => setNearbyPage((p) => Math.max(1, p - 1))}
                        >
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                          <span className="hidden sm:inline">Previous</span>
                        </Button>
                        <span className="text-xs tabular-nums text-foreground-muted">
                          Page {nearbyResult.nearby.page} of {nearbyResult.nearby.totalPages}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label="Next nearby page"
                          disabled={nearbyResult.nearby.page >= nearbyResult.nearby.totalPages}
                          onClick={() => setNearbyPage((p) => p + 1)}
                        >
                          <span className="hidden sm:inline">Next</span>
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </nav>
                    ) : null}
                  </section>

                  {/* Group 2: Remote Opportunities Across India (never radius-limited) */}
                  <section
                    aria-labelledby="remote-india-heading"
                    className="space-y-3.5 border-t border-border pt-7"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2
                        id="remote-india-heading"
                        className="text-base font-semibold tracking-[-0.015em] text-foreground"
                      >
                        Remote opportunities across India{" "}
                        <span className="font-normal text-foreground-subtle tabular-nums">
                          ({nearbyResult.remote.total})
                        </span>
                      </h2>
                      <Link
                        href="/jobs?workMode=remote"
                        className="text-xs font-medium text-accent hover:underline"
                      >
                        View all remote
                      </Link>
                    </div>

                    {nearbyResult.remote.items.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border-strong bg-surface p-6 text-center text-xs text-foreground-muted">
                        No remote opportunities match your current filters.
                      </div>
                    ) : (
                      <div className={viewMode === "list" ? "space-y-2.5" : "space-y-3.5"}>
                        {nearbyResult.remote.items.map((item) => (
                          <JobCard
                            key={item.id}
                            item={item}
                            layout={viewMode === "list" ? "row" : "card"}
                          />
                        ))}
                      </div>
                    )}
                  </section>

                  {nearbyLocation.attribution ? (
                    <p className="text-[11px] text-foreground-subtle">
                      Location lookup powered by OpenStreetMap Nominatim ({nearbyLocation.attribution}).
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : isPersonalizedActive && matchLoading ? (
            <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-foreground-muted">
              Matching your local preferences across published opportunities…
            </div>
          ) : !isPersonalizedActive && result.items.length === 0 ? (
            <EmptyState
              title={
                activeFilterCount === 0 && !query.q
                  ? emptyState?.title ?? "No published opportunities yet"
                  : "No opportunities match your current filters"
              }
              description={
                activeFilterCount === 0 && !query.q
                  ? emptyState?.description ??
                    "Verified opportunities across India will appear here once published."
                  : "Try removing one or more filters, broadening the experience level, or searching a different city or skill."
              }
              actionLabel={
                activeFilterCount > 0 || query.q
                  ? "Reset all filters"
                  : emptyState?.actionLabel ?? "Read data methodology"
              }
              actionHref={
                activeFilterCount > 0 || query.q
                  ? basePath
                  : emptyState?.actionHref ?? "/sources-and-methodology"
              }
              secondaryLabel={emptyState?.secondaryLabel ?? "Browse companies"}
              secondaryHref={emptyState?.secondaryHref ?? "/companies"}
            />
          ) : displayedItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-strong bg-surface p-8 text-center text-sm">
              <p className="font-semibold text-foreground">
                {usingFullMatch
                  ? fullMatchResult.summary.scope === "filtered_database"
                    ? "No opportunities match your profile within the active search filters"
                    : "No published opportunities match this eligibility view"
                  : "No listings on this page match the selected fit view"}
              </p>
              <p className="mt-1 text-xs text-foreground-muted">
                Switch to &ldquo;All jobs&rdquo; or &ldquo;Potential matches&rdquo;
                {activeFilterCount > 0 || query.q
                  ? ", or clear search filters to evaluate the entire published database."
                  : " to inspect roles that need additional eligibility confirmation."}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleSelectPersonalizedMode("all")}
                >
                  Show all jobs
                </Button>
                {activeFilterCount > 0 || query.q ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleReset}
                  >
                    Clear search filters
                  </Button>
                ) : null}
              </div>
            </div>
          ) : viewMode === "split" ? (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="space-y-3 xl:col-span-5">
                {displayedItems.map((item) => (
                  <JobCard
                    key={item.id}
                    item={item}
                    compact
                    matchEvaluation={
                      usingFullMatch
                        ? fullMatchResult.evaluationsById[item.id] ?? null
                        : null
                    }
                    selected={activePreviewItem?.id === item.id}
                    onSelectPreview={(picked) => setSelectedId(picked.id)}
                  />
                ))}
              </div>
              <div className="hidden xl:col-span-7 xl:block">
                {activePreviewItem ? (
                  <SplitPreviewPane item={activePreviewItem} />
                ) : null}
              </div>
            </div>
          ) : (
            <div className={viewMode === "list" ? "space-y-2.5" : "space-y-3.5"}>
              {displayedItems.map((item) => (
                <JobCard
                  key={item.id}
                  item={item}
                  matchEvaluation={
                    usingFullMatch
                      ? fullMatchResult.evaluationsById[item.id] ?? null
                      : null
                  }
                  layout={viewMode === "list" ? "row" : "card"}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {!isNearbyActive && activeTotalPages > 1 ? (
            <nav
              aria-label="Pagination"
              className="mt-8 flex items-center justify-between border-t border-border pt-5"
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Previous page"
                disabled={activePage <= 1}
                onClick={() => handlePageChange(activePage - 1)}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Previous</span>
              </Button>

              <div className="flex items-center gap-1">
                {getPaginationWindow(activePage, activeTotalPages).map(
                  (entry, idx) =>
                    entry === "ellipsis" ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-1.5 text-xs text-foreground-subtle"
                        aria-hidden="true"
                      >
                        …
                      </span>
                    ) : (
                      <Button
                        key={entry}
                        type="button"
                        size="sm"
                        variant={entry === activePage ? "default" : "ghost"}
                        aria-current={entry === activePage ? "page" : undefined}
                        onClick={() => handlePageChange(entry)}
                        className="h-8 w-8 px-0 tabular-nums"
                      >
                        {entry}
                      </Button>
                    )
                )}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Next page"
                disabled={activePage >= activeTotalPages}
                onClick={() => handlePageChange(activePage + 1)}
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </nav>
          ) : null}
        </section>
      </div>
    </div>
  );
}
