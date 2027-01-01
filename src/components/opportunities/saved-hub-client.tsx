"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  Building2,
  Clock,
  Columns2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  employmentTypeLabels,
  formatCompensation,
  formatDateIST,
  statusLabels,
  workModeLabels,
} from "@/lib/formatters";
import {
  buildSavedSearchUrl,
  createEmptySavedSearchCriteria,
  evaluateSnapshotAvailability,
  formatFreshnessLabel,
  summarizeSavedSearchCriteria,
  type SavedSearchCriteria,
  type SavedSearchRecord,
} from "@/lib/candidate/engagement";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import { CompanyLogo } from "@/components/shared/company-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { OpportunityStatus } from "@/types/domain";

interface HydratedData {
  jobs: Record<
    string,
    { status: OpportunityStatus; applicationDeadline: string | null; lastVerifiedAt: string }
  >;
  companies: Record<
    string,
    {
      openCount: number;
      recentCount: number;
      closedCount: number;
      roles: Array<{
        id: string;
        slug: string;
        title: string;
        status: OpportunityStatus;
        lastVerifiedAt: string;
        applicationDeadline: string | null;
      }>;
    }
  >;
  searchCounts: Record<string, { total: number; recentlyUpdated: number }>;
}

export function SavedHubClient() {
  const {
    hydrated,
    savedItems,
    savedSearches,
    recentlyViewed,
    followedCompanies,
    removeSaved,
    clearSaved,
    saveSearch,
    updateSearch,
    deleteSearch,
    markSearchRun,
    removeRecentlyViewed,
    clearRecentlyViewed,
    unfollowCompany,
    isCompared,
    toggleCompare,
    compareItems,
    setCompareOpen,
  } = useCandidateWorkspace();

  const [liveData, setLiveData] = React.useState<HydratedData | null>(null);
  const [liveStatus, setLiveStatus] = React.useState<"idle" | "loading" | "done" | "error">("idle");
  const [refreshing, setRefreshing] = React.useState(false);
  const activeAbortRef = React.useRef<AbortController | null>(null);

  // Search create/edit dialog
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingSearch, setEditingSearch] = React.useState<SavedSearchRecord | null>(null);
  const [draftName, setDraftName] = React.useState("");
  const [draftQ, setDraftQ] = React.useState("");
  const [draftLocation, setDraftLocation] = React.useState("");
  const [draftCompany, setDraftCompany] = React.useState("");
  const [draftSkills, setDraftSkills] = React.useState("");

  const fetchLiveStatus = React.useCallback(async () => {
    const jobSlugs = Array.from(
      new Set([
        ...savedItems.map((i) => i.slug),
        ...recentlyViewed.map((i) => i.slug),
      ])
    ).slice(0, 25);
    const companySlugs = followedCompanies.map((c) => c.slug).slice(0, 15);
    const searches = savedSearches.slice(0, 10).map((s) => ({
      id: s.id,
      criteria: s.criteria,
    }));

    if (jobSlugs.length === 0 && companySlugs.length === 0 && searches.length === 0) {
      setLiveData(null);
      setLiveStatus("done");
      return;
    }

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;
    setRefreshing(true);
    setLiveStatus("loading");
    try {
      const res = await fetch("/api/engagement/hydrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ jobSlugs, companySlugs, searches }),
      });
      if (res.ok) {
        const json = (await res.json()) as HydratedData;
        setLiveData(json);
        setLiveStatus("done");
      } else {
        setLiveStatus("error");
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === "AbortError")) {
        setLiveStatus("error");
      }
    } finally {
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
        setRefreshing(false);
      }
    }
  }, [savedItems, recentlyViewed, followedCompanies, savedSearches]);

  React.useEffect(() => {
    if (!hydrated) return;
    const jobSlugs = Array.from(
      new Set([
        ...savedItems.map((i) => i.slug),
        ...recentlyViewed.map((i) => i.slug),
      ])
    ).slice(0, 25);
    const companySlugs = followedCompanies.map((c) => c.slug).slice(0, 15);
    const searches = savedSearches.slice(0, 10).map((s) => ({
      id: s.id,
      criteria: s.criteria,
    }));

    if (jobSlugs.length === 0 && companySlugs.length === 0 && searches.length === 0) {
      return;
    }

    const controller = new AbortController();
    activeAbortRef.current = controller;
    let cancelled = false;
    const timeoutId = window.setTimeout(async () => {
      setLiveStatus("loading");
      try {
        const res = await fetch("/api/engagement/hydrate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ jobSlugs, companySlugs, searches }),
        });
        if (!cancelled) {
          if (res.ok) {
            const json = (await res.json()) as HydratedData;
            setLiveData(json);
            setLiveStatus("done");
          } else {
            setLiveStatus("error");
          }
        }
      } catch (err) {
        if (!cancelled && !(err instanceof Error && err.name === "AbortError")) {
          setLiveStatus("error");
        }
      }
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [hydrated, savedItems, recentlyViewed, followedCompanies, savedSearches]);

  function openNewSearch() {
    setEditingSearch(null);
    setDraftName("");
    setDraftQ("");
    setDraftLocation("");
    setDraftCompany("");
    setDraftSkills("");
    setEditorOpen(true);
  }

  function openEditSearch(search: SavedSearchRecord) {
    setEditingSearch(search);
    setDraftName(search.name);
    setDraftQ(search.criteria.q);
    setDraftLocation(search.criteria.location.join(", "));
    setDraftCompany(search.criteria.company);
    setDraftSkills(search.criteria.skills.join(", "));
    setEditorOpen(true);
  }

  function handleSaveEditor(e: React.FormEvent) {
    e.preventDefault();
    if (!draftName.trim()) {
      return;
    }
    const base: SavedSearchCriteria = editingSearch
      ? { ...editingSearch.criteria }
      : createEmptySavedSearchCriteria();
    const nextCriteria: SavedSearchCriteria = {
      ...base,
      q: draftQ.trim(),
      company: draftCompany.trim(),
      location: draftLocation
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 10),
      skills: draftSkills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 15),
    };
    if (editingSearch) {
      updateSearch(editingSearch.id, draftName, nextCriteria);
    } else {
      saveSearch(draftName, nextCriteria);
    }
    setEditorOpen(false);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
            Saved Hub
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-foreground-muted">
            Your saved roles, saved searches, viewing history, and followed
            companies stored in this browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void fetchLiveStatus()}
            disabled={refreshing}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Refresh status</span>
          </Button>
        </div>
      </div>

      <Tabs defaultValue="saved" className="mt-6">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 p-1 sm:w-auto sm:grid-cols-4">
          <TabsTrigger value="saved" className="py-2">Saved ({savedItems.length})</TabsTrigger>
          <TabsTrigger value="searches" className="py-2">Searches ({savedSearches.length})</TabsTrigger>
          <TabsTrigger value="viewed" className="py-2">Viewed ({recentlyViewed.length})</TabsTrigger>
          <TabsTrigger value="following" className="py-2">
            Following ({followedCompanies.length})
          </TabsTrigger>
        </TabsList>

        {/* Saved Jobs */}
        <TabsContent value="saved" className="mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-foreground-muted">
              Sorted by most recently saved. Freshness checks query public status only.
            </p>
            <div className="flex items-center gap-2">
              {compareItems.length >= 2 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="accent"
                  onClick={() => setCompareOpen(true)}
                >
                  <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Compare ({compareItems.length})</span>
                </Button>
              ) : null}
              {savedItems.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearSaved}
                  className="text-xs text-danger hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear all</span>
                </Button>
              ) : null}
            </div>
          </div>

          {savedItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-strong bg-surface p-10 text-center">
              <Bookmark className="mx-auto h-7 w-7 text-foreground-subtle" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold text-foreground">
                No saved opportunities yet
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-foreground-muted">
                Bookmark any listing on Jobs, Internships, or Off-Campus pages to keep
                a private shortlist on this device.
              </p>
              <Button asChild size="sm" className="mt-4">
                <Link href="/jobs">Browse jobs</Link>
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {savedItems.map((item) => {
                const live = liveData?.jobs[item.slug];
                const effectiveStatus = live?.status ?? item.status;
                const effectiveDeadline =
                  live?.applicationDeadline !== undefined
                    ? live.applicationDeadline
                    : item.applicationDeadline;
                const effectiveVerifiedAt = live?.lastVerifiedAt ?? item.lastVerifiedAt;
                const availability = evaluateSnapshotAvailability(
                  effectiveStatus,
                  effectiveDeadline
                );
                const compared = isCompared(item.id);

                return (
                  <article
                    key={item.id}
                    className="flex flex-col rounded-xl border border-border bg-surface p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <CompanyLogo
                          name={item.companyName}
                          logoUrl={item.companyLogoUrl}
                          size="md"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/opportunities/${item.slug}`}
                            className="line-clamp-2 text-sm font-semibold text-foreground hover:text-accent"
                          >
                            {item.title}
                          </Link>
                          <p className="mt-0.5 truncate text-xs text-foreground-muted">
                            <Link
                              href={`/companies/${item.companySlug}`}
                              className="hover:underline"
                            >
                              {item.companyName}
                            </Link>{" "}
                            · {item.locationText}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeSaved(item.id)}
                        aria-label={`Remove ${item.title} from saved jobs`}
                        className="rounded p-1 text-foreground-subtle hover:bg-muted hover:text-foreground cursor-pointer"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Badge variant="outline">
                        {employmentTypeLabels[item.employmentType]}
                      </Badge>
                      <Badge variant="neutral">{workModeLabels[item.workMode]}</Badge>
                      <Badge
                        variant={
                          availability.isInactive
                            ? "danger"
                            : availability.state === "closing_soon"
                              ? "warning"
                              : "accent"
                        }
                      >
                        {effectiveStatus
                          ? statusLabels[effectiveStatus]
                          : availability.label}
                      </Badge>
                    </div>

                    <p className="mt-2.5 text-xs text-foreground-subtle tabular-nums">
                      {formatFreshnessLabel(effectiveVerifiedAt)}
                      {effectiveDeadline
                        ? ` · Deadline ${formatDateIST(effectiveDeadline)}`
                        : ""}
                      {" · Saved "}
                      {formatDateIST(item.savedAt)}
                    </p>

                    <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
                      <span className="font-semibold tabular-nums text-foreground">
                        {formatCompensation(item.compensation)}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleCompare(item)}
                          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium cursor-pointer ${
                            compared
                              ? "bg-accent-soft text-accent"
                              : "text-foreground-muted hover:bg-muted hover:text-foreground"
                          }`}
                        >
                          <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{compared ? "Comparing" : "Compare"}</span>
                        </button>
                        <Link
                          href={`/opportunities/${item.slug}`}
                          className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                        >
                          <span>View</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Saved Searches */}
        <TabsContent value="searches" className="mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-foreground-muted">
              Only public search filters are saved here.
            </p>
            <Button type="button" size="sm" onClick={openNewSearch}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New saved search</span>
            </Button>
          </div>

          {savedSearches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-strong bg-surface p-10 text-center">
              <Search className="mx-auto h-7 w-7 text-foreground-subtle" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold text-foreground">
                No saved searches yet
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-foreground-muted">
                Create a named search here or click “Save search” on the Jobs page to
                track live counts locally.
              </p>
              <Button type="button" size="sm" onClick={openNewSearch} className="mt-4">
                Create saved search
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {savedSearches.map((search, searchIdx) => {
                const tags = summarizeSavedSearchCriteria(search.criteria);
                const counts = liveData?.searchCounts[search.id];
                const withinLiveCap = searchIdx < 10;
                return (
                  <article
                    key={search.id}
                    className="flex flex-col rounded-xl border border-border bg-surface p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          {search.name}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-foreground-subtle">
                          Updated {formatDateIST(search.updatedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditSearch(search)}
                          aria-label={`Edit ${search.name}`}
                          className="rounded p-1.5 text-foreground-subtle hover:bg-muted hover:text-foreground cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSearch(search.id)}
                          aria-label={`Delete ${search.name}`}
                          className="rounded p-1.5 text-foreground-subtle hover:bg-muted hover:text-danger cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {tags.length > 0 ? (
                        tags.map((tag) => (
                          <Badge key={tag} variant="neutral" className="text-[11px]">
                            {tag}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-foreground-subtle">
                          All published opportunities
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2 tabular-nums">
                        {counts ? (
                          <>
                            <span className="font-semibold text-foreground">
                              {counts.total} matching
                            </span>
                            {counts.recentlyUpdated > 0 ? (
                              <Badge variant="accent" className="text-[10px]">
                                {counts.recentlyUpdated} updated in 7d
                              </Badge>
                            ) : null}
                          </>
                        ) : !withinLiveCap ? (
                          <span className="text-foreground-subtle">
                            Open search to check count
                          </span>
                        ) : liveStatus === "error" ? (
                          <span className="text-foreground-subtle">
                            Count unavailable
                          </span>
                        ) : liveStatus === "done" ? (
                          <span className="text-foreground-subtle">
                            Refresh to check count
                          </span>
                        ) : (
                          <span className="text-foreground-subtle">
                            Checking live count…
                          </span>
                        )}
                      </div>
                      <Link
                        href={buildSavedSearchUrl(search.criteria)}
                        onClick={() => markSearchRun(search.id)}
                        className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                      >
                        <span>Run search</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Recently Viewed */}
        <TabsContent value="viewed" className="mt-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <p className="text-xs text-foreground-muted">
              Bounded local history (up to 20 unique roles).
            </p>
            {recentlyViewed.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearRecentlyViewed}
                className="text-xs text-danger hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear history</span>
              </Button>
            ) : null}
          </div>

          {recentlyViewed.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-strong bg-surface p-10 text-center">
              <Clock className="mx-auto h-7 w-7 text-foreground-subtle" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold text-foreground">
                No recently viewed opportunities
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-foreground-muted">
                Roles you inspect are remembered strictly inside this browser.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
              {recentlyViewed.map((entry) => {
                const live = liveData?.jobs[entry.slug];
                const effectiveStatus = live?.status ?? entry.status;
                const effectiveDeadline =
                  live?.applicationDeadline !== undefined
                    ? live.applicationDeadline
                    : entry.applicationDeadline;
                const availability = evaluateSnapshotAvailability(
                  effectiveStatus,
                  effectiveDeadline
                );

                return (
                  <li
                    key={entry.id}
                    className="flex items-start justify-between gap-3 p-4"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/opportunities/${entry.slug}`}
                        className="text-sm font-semibold text-foreground hover:text-accent"
                      >
                        {entry.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-foreground-muted">
                        {entry.companyName} · {entry.locationText} ·{" "}
                        {employmentTypeLabels[entry.employmentType]}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-foreground-subtle">
                          Viewed {formatDateIST(entry.viewedAt)}
                        </span>
                        {availability.isInactive ? (
                          <Badge variant="danger" className="text-[10px]">
                            {availability.label}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeRecentlyViewed(entry.id)}
                      aria-label={`Remove ${entry.title} from recently viewed`}
                      className="rounded p-1.5 text-foreground-subtle hover:bg-muted hover:text-foreground cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>

        {/* Followed Companies */}
        <TabsContent value="following" className="mt-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <p className="text-xs text-foreground-muted">
              Followed locally on this device.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link href="/companies">Explore companies</Link>
            </Button>
          </div>

          {followedCompanies.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-strong bg-surface p-10 text-center">
              <Building2 className="mx-auto h-7 w-7 text-foreground-subtle" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold text-foreground">
                No followed companies yet
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-foreground-muted">
                Open any company profile and click “Follow company” to keep track of
                its published, recently added, and closed listings here.
              </p>
              <Button asChild size="sm" className="mt-4">
                <Link href="/companies">Browse companies</Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {followedCompanies.map((company) => {
                const live = liveData?.companies[company.slug];
                return (
                  <article
                    key={company.id}
                    className="rounded-xl border border-border bg-surface p-5"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <CompanyLogo
                          name={company.name}
                          logoUrl={company.logoUrl}
                          size="md"
                        />
                        <div>
                          <Link
                            href={`/companies/${company.slug}`}
                            className="text-base font-semibold text-foreground hover:text-accent"
                          >
                            {company.name}
                          </Link>
                          <p className="text-xs text-foreground-muted">
                            {company.industry}
                            {company.headquartersCity
                              ? ` · ${company.headquartersCity}`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {live ? (
                          <>
                            <Badge variant="accent">
                              {live.openCount} open
                            </Badge>
                            {live.recentCount > 0 ? (
                              <Badge variant="outline">
                                {live.recentCount} new (7d)
                              </Badge>
                            ) : null}
                            {live.closedCount > 0 ? (
                              <Badge variant="neutral">
                                {live.closedCount} closed
                              </Badge>
                            ) : null}
                          </>
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => unfollowCompany(company.id)}
                        >
                          Unfollow
                        </Button>
                      </div>
                    </div>

                    {live && live.roles.length > 0 ? (
                      <ul className="mt-4 grid grid-cols-1 gap-2 border-t border-border pt-4 sm:grid-cols-2">
                        {live.roles.map((role) => (
                          <li
                            key={role.id}
                            className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface-muted/40 px-3 py-2 text-xs"
                          >
                            <Link
                              href={`/opportunities/${role.slug}`}
                              className="truncate font-medium text-foreground hover:text-accent"
                            >
                              {role.title}
                            </Link>
                            <Badge
                              variant={
                                role.status === "closed" || role.status === "expired"
                                  ? "neutral"
                                  : "outline"
                              }
                              className="shrink-0 text-[10px]"
                            >
                              {statusLabels[role.status]}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    ) : live ? (
                      <p className="mt-3 border-t border-border pt-3 text-xs text-foreground-subtle">
                        No published listings currently linked to this company.
                      </p>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Edit / Create Saved Search Dialog */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingSearch ? "Edit saved search" : "Create saved search"}
            </DialogTitle>
            <DialogDescription>
              Stores public search filters only inside this browser.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEditor} className="space-y-3.5">
            <div>
              <label htmlFor="hub-search-name" className="mb-1 block text-xs font-medium">
                Search name *
              </label>
              <Input
                id="hub-search-name"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="e.g. Pune QA Fresher"
                required
                maxLength={100}
              />
            </div>
            <div>
              <label htmlFor="hub-search-q" className="mb-1 block text-xs font-medium">
                Keywords
              </label>
              <Input
                id="hub-search-q"
                value={draftQ}
                onChange={(e) => setDraftQ(e.target.value)}
                placeholder="e.g. Backend Engineer, Analyst"
                maxLength={160}
              />
            </div>
            <div>
              <label htmlFor="hub-search-company" className="mb-1 block text-xs font-medium">
                Company filter
              </label>
              <Input
                id="hub-search-company"
                value={draftCompany}
                onChange={(e) => setDraftCompany(e.target.value)}
                placeholder="e.g. Acme"
                maxLength={160}
              />
            </div>
            <div>
              <label htmlFor="hub-search-loc" className="mb-1 block text-xs font-medium">
                Location slugs (comma-separated)
              </label>
              <Input
                id="hub-search-loc"
                value={draftLocation}
                onChange={(e) => setDraftLocation(e.target.value)}
                placeholder="bengaluru, hyderabad, remote-india"
              />
            </div>
            <div>
              <label htmlFor="hub-search-skills" className="mb-1 block text-xs font-medium">
                Skills (comma-separated)
              </label>
              <Input
                id="hub-search-skills"
                value={draftSkills}
                onChange={(e) => setDraftSkills(e.target.value)}
                placeholder="TypeScript, SQL, Python"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditorOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm">
                {editingSearch ? "Save changes" : "Save search"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
