"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Bookmark,
  Clock,
  Columns2,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  employmentTypeLabels,
  formatCompensation,
  formatDateIST,
  workModeLabels,
} from "@/lib/formatters";
import {
  buildSavedSearchUrl,
  evaluateSnapshotAvailability,
  formatFreshnessLabel,
  summarizeSavedSearchCriteria,
} from "@/lib/candidate/engagement";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import { CompanyLogo } from "@/components/shared/company-logo";
import { SampleBadge } from "@/components/shared/sample-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type DrawerTab = "saved" | "searches" | "viewed" | "following";

export function SavedJobsDrawer() {
  const {
    savedItems,
    savedSearches,
    recentlyViewed,
    followedCompanies,
    isSavedDrawerOpen,
    setSavedDrawerOpen,
    removeSaved,
    clearSaved,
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
  const [activeTab, setActiveTab] = React.useState<DrawerTab>("saved");

  const tabs: Array<{ id: DrawerTab; label: string; count: number }> = [
    { id: "saved", label: "Saved", count: savedItems.length },
    { id: "searches", label: "Searches", count: savedSearches.length },
    { id: "viewed", label: "Viewed", count: recentlyViewed.length },
    { id: "following", label: "Following", count: followedCompanies.length },
  ];

  return (
    <Sheet open={isSavedDrawerOpen} onOpenChange={setSavedDrawerOpen}>
      <SheetContent side="right" className="max-w-md">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Your local workspace</span>
          </SheetTitle>
          <SheetDescription>
            Saved privately in this browser — no account or registration needed.
          </SheetDescription>
        </SheetHeader>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Saved workspace sections"
          className="grid grid-cols-4 border-b border-border bg-surface-muted/40 px-2"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center justify-center gap-1 border-b-2 px-1 py-2.5 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer",
                  active
                    ? "border-accent text-foreground"
                    : "border-transparent text-foreground-muted hover:text-foreground"
                )}
              >
                <span>{tab.label}</span>
                {tab.count > 0 ? (
                  <span className="rounded-full bg-muted px-1.5 text-[10px] tabular-nums text-foreground-subtle">
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {activeTab === "saved" ? (
            savedItems.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 py-12 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface-muted text-foreground-subtle">
                  <Bookmark className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-foreground">
                  No saved roles yet
                </p>
                <p className="mt-1 text-xs leading-relaxed text-foreground-muted">
                  Tap the bookmark icon on any job card or detail page to keep a
                  private shortlist on this device.
                </p>
                <SheetClose asChild>
                  <Button asChild size="sm" className="mt-4">
                    <Link href="/jobs">Browse opportunities</Link>
                  </Button>
                </SheetClose>
              </div>
            ) : (
              <ul className="space-y-3">
                {savedItems.map((item) => {
                  const compared = isCompared(item.id);
                  const availability = evaluateSnapshotAvailability(
                    item.status,
                    item.applicationDeadline
                  );
                  return (
                    <li
                      key={item.id}
                      className="rounded-lg border border-border bg-surface p-3.5 transition-colors hover:border-border-strong"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <CompanyLogo
                            name={item.companyName}
                            logoUrl={item.companyLogoUrl}
                            size="sm"
                            className="mt-0.5"
                          />
                          <div className="min-w-0">
                            <SheetClose asChild>
                              <Link
                                href={`/jobs/${item.slug}`}
                                className="line-clamp-2 text-sm font-semibold leading-snug text-foreground transition-colors hover:text-accent"
                              >
                                {item.title}
                              </Link>
                            </SheetClose>
                            <p className="mt-0.5 truncate text-xs text-foreground-muted">
                              {item.companyName} · {item.locationText}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeSaved(item.id)}
                          aria-label={`Remove ${item.title} from saved jobs`}
                          className="rounded p-1 text-foreground-subtle hover:bg-muted hover:text-foreground cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline">
                          {employmentTypeLabels[item.employmentType]}
                        </Badge>
                        <Badge variant="neutral">{workModeLabels[item.workMode]}</Badge>
                        {availability.isInactive ? (
                          <Badge variant="danger">{availability.label}</Badge>
                        ) : availability.state === "closing_soon" ? (
                          <Badge variant="warning">Closing soon</Badge>
                        ) : null}
                        {item.isSample ? <SampleBadge label="Sample" /> : null}
                      </div>

                      <p className="mt-2 text-[11px] text-foreground-subtle tabular-nums">
                        {formatFreshnessLabel(item.lastVerifiedAt)}
                        {item.applicationDeadline
                          ? ` · Deadline ${formatDateIST(item.applicationDeadline)}`
                          : ""}
                      </p>

                      <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2.5 text-xs">
                        <span className="font-semibold tabular-nums text-foreground">
                          {formatCompensation(item.compensation)}
                        </span>

                        <button
                          type="button"
                          onClick={() => toggleCompare(item)}
                          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                            compared
                              ? "bg-accent-soft text-accent"
                              : "text-foreground-muted hover:bg-muted hover:text-foreground"
                          }`}
                        >
                          <Columns2 className="h-3 w-3" aria-hidden="true" />
                          <span>{compared ? "Comparing" : "Compare"}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          ) : null}

          {activeTab === "searches" ? (
            savedSearches.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 py-12 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface-muted text-foreground-subtle">
                  <Search className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-foreground">
                  No saved searches yet
                </p>
                <p className="mt-1 text-xs leading-relaxed text-foreground-muted">
                  Use “Save search” on the Jobs page to store public filters locally.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {savedSearches.map((search) => {
                  const tags = summarizeSavedSearchCriteria(search.criteria);
                  return (
                    <li
                      key={search.id}
                      className="rounded-lg border border-border bg-surface p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-foreground">
                          {search.name}
                        </p>
                        <button
                          type="button"
                          onClick={() => deleteSearch(search.id)}
                          aria-label={`Delete saved search ${search.name}`}
                          className="rounded p-1 text-foreground-subtle hover:bg-muted hover:text-danger cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {tags.length > 0 ? (
                          tags.slice(0, 5).map((tag) => (
                            <Badge key={tag} variant="neutral" className="text-[10px]">
                              {tag}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-foreground-subtle">
                            All published opportunities
                          </span>
                        )}
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-border pt-2">
                        <span className="text-[11px] text-foreground-subtle">
                          Saved {formatDateIST(search.createdAt)}
                        </span>
                        <SheetClose asChild>
                          <Link
                            href={buildSavedSearchUrl(search.criteria)}
                            onClick={() => markSearchRun(search.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                          >
                            <span>Run search</span>
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </SheetClose>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          ) : null}

          {activeTab === "viewed" ? (
            recentlyViewed.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 py-12 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface-muted text-foreground-subtle">
                  <Clock className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-foreground">
                  No viewing history yet
                </p>
                <p className="mt-1 text-xs leading-relaxed text-foreground-muted">
                  Jobs you open are stored locally (up to 20 recent items) and never
                  sent to the server.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {recentlyViewed.map((entry) => {
                  const availability = evaluateSnapshotAvailability(
                    entry.status,
                    entry.applicationDeadline
                  );
                  return (
                    <li
                      key={entry.id}
                      className="flex items-start justify-between gap-2 rounded-lg border border-border bg-surface p-3"
                    >
                      <div className="min-w-0">
                        <SheetClose asChild>
                          <Link
                            href={`/jobs/${entry.slug}`}
                            className="line-clamp-1 text-sm font-semibold text-foreground hover:text-accent"
                          >
                            {entry.title}
                          </Link>
                        </SheetClose>
                        <p className="mt-0.5 truncate text-xs text-foreground-muted">
                          {entry.companyName} · {entry.locationText}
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
                        aria-label={`Remove ${entry.title} from history`}
                        className="rounded p-1 text-foreground-subtle hover:bg-muted hover:text-foreground cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          ) : null}

          {activeTab === "following" ? (
            followedCompanies.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 py-12 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface-muted text-foreground-subtle">
                  <Bell className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-foreground">
                  No followed companies yet
                </p>
                <p className="mt-1 text-xs leading-relaxed text-foreground-muted">
                  Visit any company profile and click Follow company to track its
                  roles locally without an account.
                </p>
                <SheetClose asChild>
                  <Button asChild size="sm" variant="outline" className="mt-4">
                    <Link href="/companies">Browse companies</Link>
                  </Button>
                </SheetClose>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {followedCompanies.map((company) => (
                  <li
                    key={company.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface p-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CompanyLogo
                        name={company.name}
                        logoUrl={company.logoUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <SheetClose asChild>
                          <Link
                            href={`/companies/${company.slug}`}
                            className="block truncate text-sm font-semibold text-foreground hover:text-accent"
                          >
                            {company.name}
                          </Link>
                        </SheetClose>
                        <p className="truncate text-xs text-foreground-muted">
                          {company.industry || company.headquartersCity}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => unfollowCompany(company.id)}
                      className="rounded border border-border px-2 py-1 text-[11px] font-medium text-foreground-muted hover:bg-muted hover:text-foreground cursor-pointer"
                    >
                      Unfollow
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </div>

        {/* Footer Actions */}
        <div className="space-y-2 border-t border-border bg-surface-muted/50 p-4">
          <div className="flex items-center justify-between gap-2">
            {activeTab === "saved" && savedItems.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearSaved}
                className="text-xs text-danger hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear saved</span>
              </Button>
            ) : activeTab === "viewed" && recentlyViewed.length > 0 ? (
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
            ) : (
              <SheetClose asChild>
                <Link
                  href="/alerts"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                >
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Optional email alerts</span>
                </Link>
              </SheetClose>
            )}

            {activeTab === "saved" && compareItems.length >= 2 ? (
              <Button
                type="button"
                size="sm"
                variant="accent"
                onClick={() => {
                  setSavedDrawerOpen(false);
                  setCompareOpen(true);
                }}
              >
                <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Compare ({compareItems.length})</span>
              </Button>
            ) : (
              <SheetClose asChild>
                <Button asChild size="sm" variant="outline">
                  <Link href="/saved">
                    <span>Open full hub</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </SheetClose>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
