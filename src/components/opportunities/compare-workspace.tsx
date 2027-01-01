"use client";

import Link from "next/link";
import { ArrowUpRight, Columns2, X } from "lucide-react";
import {
  employmentTypeLabels,
  formatBatches,
  formatCompensation,
  formatDateIST,
  formatExperienceRange,
  workModeLabels,
} from "@/lib/formatters";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import { CompanyLogo } from "@/components/shared/company-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function CompareWorkspace() {
  const {
    compareItems,
    isCompareOpen,
    setCompareOpen,
    removeCompare,
    clearCompare,
  } = useCandidateWorkspace();

  return (
    <>
      {/* Floating compact comparison tray */}
      {compareItems.length > 0 && !isCompareOpen ? (
        <div
          role="region"
          aria-label="Job comparison queue"
          className="no-print fixed bottom-20 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border-strong bg-surface-elevated/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md sm:bottom-4 sm:flex-nowrap sm:gap-3 sm:px-4"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
              <Columns2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold tabular-nums text-foreground">
                Comparing {compareItems.length} of 3 roles
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                {compareItems.map((item) => (
                  <span
                    key={item.id}
                    className="inline-flex max-w-[160px] items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px] text-foreground-muted"
                  >
                    <span className="truncate">{item.companyName}</span>
                    <button
                      type="button"
                      onClick={() => removeCompare(item.id)}
                      aria-label={`Remove ${item.title} from comparison`}
                      className="text-foreground-subtle hover:text-foreground cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearCompare}
              className="h-8 px-2 text-xs"
            >
              Clear
            </Button>
            <Button
              type="button"
              size="sm"
              variant="accent"
              disabled={compareItems.length < 2}
              onClick={() => setCompareOpen(true)}
            >
              Compare now
            </Button>
          </div>
        </div>
      ) : null}

      {/* Side-by-side comparison matrix dialog */}
      <Dialog open={isCompareOpen} onOpenChange={setCompareOpen}>
        <DialogContent className="max-w-4xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Columns2 className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>Compare opportunities</span>
            </DialogTitle>
            <DialogDescription>
              Side-by-side summary of disclosed details only—missing values are
              never estimated.
            </DialogDescription>
          </DialogHeader>

          {compareItems.length === 0 ? (
            <p className="py-8 text-center text-sm text-foreground-subtle">
              Add at least two roles to compare them side by side.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border">
                    <th className="w-36 py-3 pr-4 align-top font-semibold uppercase tracking-wider text-foreground-subtle">
                      Field
                    </th>
                    {compareItems.map((item) => (
                      <th key={item.id} className="py-3 px-3 align-top">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <CompanyLogo
                              name={item.companyName}
                              logoUrl={item.companyLogoUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <Link
                                href={`/opportunities/${item.slug}`}
                                onClick={() => setCompareOpen(false)}
                                className="line-clamp-2 text-sm font-semibold leading-snug text-foreground hover:text-accent"
                              >
                                {item.title}
                              </Link>
                              <p className="mt-0.5 font-normal text-foreground-muted">
                                {item.companyName}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeCompare(item.id)}
                            aria-label={`Remove ${item.title}`}
                            className="rounded p-1 text-foreground-subtle hover:bg-muted cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-sm">
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-foreground-subtle">
                      Compensation
                    </td>
                    {compareItems.map((item) => (
                      <td
                        key={item.id}
                        className="px-3 py-3 font-semibold tabular-nums text-foreground"
                      >
                        {formatCompensation(item.compensation)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-foreground-subtle">
                      Type & Mode
                    </td>
                    {compareItems.map((item) => (
                      <td key={item.id} className="px-3 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="outline">
                            {employmentTypeLabels[item.employmentType]}
                          </Badge>
                          <Badge variant="neutral">
                            {workModeLabels[item.workMode]}
                          </Badge>
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-foreground-subtle">
                      Location(s)
                    </td>
                    {compareItems.map((item) => (
                      <td key={item.id} className="px-3 py-3 text-xs text-foreground">
                        {item.locationText}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-foreground-subtle">
                      Experience
                    </td>
                    {compareItems.map((item) => (
                      <td
                        key={item.id}
                        className="px-3 py-3 text-xs tabular-nums text-foreground"
                      >
                        {formatExperienceRange(
                          item.experienceBand,
                          item.minExperienceYears,
                          item.maxExperienceYears
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-foreground-subtle">
                      Batch
                    </td>
                    {compareItems.map((item) => (
                      <td
                        key={item.id}
                        className="px-3 py-3 text-xs tabular-nums text-foreground"
                      >
                        {formatBatches(item.graduationBatches)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-foreground-subtle">
                      Deadline (IST)
                    </td>
                    {compareItems.map((item) => (
                      <td
                        key={item.id}
                        className="px-3 py-3 text-xs tabular-nums text-foreground"
                      >
                        {item.applicationDeadline
                          ? formatDateIST(item.applicationDeadline)
                          : "Not specified"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-foreground-subtle">
                      Sources
                    </td>
                    {compareItems.map((item) => (
                      <td
                        key={item.id}
                        className="px-3 py-3 text-xs tabular-nums text-foreground-muted"
                      >
                        {item.sourceCount} known · Verified{" "}
                        {formatDateIST(item.lastVerifiedAt)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-foreground-subtle">
                      Details
                    </td>
                    {compareItems.map((item) => (
                      <td key={item.id} className="px-3 py-3">
                        <Button asChild size="sm" variant="outline">
                          <Link
                            href={`/opportunities/${item.slug}`}
                            onClick={() => setCompareOpen(false)}
                          >
                            <span>Open listing</span>
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </Button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
