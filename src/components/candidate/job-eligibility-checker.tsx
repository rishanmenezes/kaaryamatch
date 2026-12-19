"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  SlidersHorizontal,
  XCircle,
} from "lucide-react";
import type { OpportunityDetailView } from "@/types/domain";
import {
  detailViewToMatchInput,
  evaluateOpportunityMatch,
  type CheckResultStatus,
} from "@/lib/candidate/matching-engine";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function statusIcon(status: CheckResultStatus) {
  switch (status) {
    case "satisfied":
      return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />;
    case "not_satisfied":
      return <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />;
    case "needs_confirmation":
      return <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />;
    default:
      return <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-foreground-subtle" aria-hidden="true" />;
  }
}

export function JobEligibilityChecker({ detail }: { detail: OpportunityDetailView }) {
  const { candidatePreferences, hasPreferences, setPreferencesOpen } =
    useCandidateWorkspace();

  const evaluation = React.useMemo(
    () =>
      hasPreferences
        ? evaluateOpportunityMatch(
            candidatePreferences,
            detailViewToMatchInput(detail)
          )
        : null,
    [candidatePreferences, hasPreferences, detail]
  );

  const badgeVariant =
    evaluation?.eligibilityStatus === "likely_eligible"
      ? "accent"
      : evaluation?.eligibilityStatus === "does_not_match"
        ? "danger"
        : "warning";

  return (
    <section
      id="eligibility-check"
      aria-labelledby="eligibility-check-heading"
      className="scroll-mt-24 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="eligibility-check-heading"
            className="text-base font-semibold tracking-[-0.015em] text-foreground"
          >
            Personal Eligibility & Skills Check
          </h2>
          <p className="mt-0.5 text-xs text-foreground-muted">
            Rule-based comparison using only your local browser preferences — no
            login, no upload, never guarantees shortlisting.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setPreferencesOpen(true)}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{hasPreferences ? "Edit my profile" : "Check my fit"}</span>
        </Button>
      </div>

      {!hasPreferences || !evaluation ? (
        <div className="mt-4 rounded-lg border border-dashed border-border-strong bg-surface-muted/40 p-4 text-xs text-foreground-muted">
          Add your degree, branch, graduation batch, experience, or skills in{" "}
          <button
            type="button"
            onClick={() => setPreferencesOpen(true)}
            className="cursor-pointer font-semibold text-accent underline underline-offset-2"
          >
            My Fit Preferences
          </button>{" "}
          to see which stated requirements are satisfied, missing, or not
          disclosed for this opening.
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {/* Verdict Banner */}
          <div className="rounded-lg border border-border bg-surface-muted/45 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={badgeVariant}>{evaluation.eligibilityLabel}</Badge>
              <span className="text-[11px] text-foreground-subtle">
                Deterministic rules · AI explanation unavailable (no API key configured)
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-foreground-muted">
              {evaluation.eligibilityDescription}
            </p>
          </div>

          {/* Mandatory Requirements Breakdown */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
              Requirement-by-requirement breakdown
            </h3>
            <ul className="mt-2.5 divide-y divide-border rounded-lg border border-border">
              {evaluation.checks.map((chk) => (
                <li key={chk.field} className="flex items-start gap-2.5 p-3 text-xs">
                  {statusIcon(chk.status)}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{chk.label}</span>
                      <span className="text-[10px] uppercase tracking-wider text-foreground-subtle">
                        {chk.status === "satisfied"
                          ? "Satisfied"
                          : chk.status === "not_satisfied"
                            ? "Not satisfied"
                            : chk.status === "needs_confirmation"
                              ? "Needs confirmation"
                              : "Not disclosed"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-foreground-muted">{chk.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Skills Gap & Learning Priority */}
          {(evaluation.skillsGap.matchingRequired.length > 0 ||
            evaluation.skillsGap.missingRequired.length > 0 ||
            evaluation.skillsGap.missingPreferred.length > 0) && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-surface-muted/35 p-3.5 text-xs">
                <p className="font-semibold text-foreground">Matching skills</p>
                {evaluation.skillsGap.matchingRequired.length > 0 ||
                evaluation.skillsGap.matchingPreferred.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {evaluation.skillsGap.matchingRequired.map((s) => (
                      <Badge key={`mr-${s}`} variant="accent">
                        {s}
                      </Badge>
                    ))}
                    {evaluation.skillsGap.matchingPreferred.map((s) => (
                      <Badge key={`mp-${s}`} variant="outline">
                        {s} (pref)
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1.5 italic text-foreground-subtle">
                    No overlapping skills detected yet.
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-border bg-surface-muted/35 p-3.5 text-xs">
                <p className="font-semibold text-foreground">
                  Skills gap & suggested learning priority
                </p>
                {evaluation.skillsGap.learningPriority.length > 0 ? (
                  <ul className="mt-2 space-y-1.5 text-foreground-muted">
                    {evaluation.skillsGap.learningPriority.map((item) => (
                      <li key={item.skill} className="flex items-start justify-between gap-2">
                        <span className="font-medium text-foreground">{item.skill}</span>
                        <Badge variant={item.priority === "high" ? "warning" : "neutral"}>
                          {item.priority === "high" ? "Required" : "Preferred"}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 italic text-foreground-subtle">
                    No missing listed skills found.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Soft Preference Relevance (clearly separated) */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
              Preference relevance (separate from eligibility)
            </h3>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {evaluation.preferenceRelevance.map((p) => (
                <div
                  key={p.field}
                  className="rounded-md border border-border bg-surface-muted/30 px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">{p.label}</span>
                    <span
                      className={
                        p.status === "matched"
                          ? "text-[11px] font-medium text-accent"
                          : p.status === "not_matched"
                            ? "text-[11px] text-warning"
                            : "text-[11px] text-foreground-subtle"
                      }
                    >
                      {p.status === "matched"
                        ? "Matched"
                        : p.status === "partial"
                          ? "Partial"
                          : p.status === "not_matched"
                            ? "Outside pref"
                            : "Unspecified"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-foreground-muted">{p.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {evaluation.unavailableInfo.length > 0 ? (
            <p className="text-[11px] text-foreground-subtle">
              Information not disclosed by the source:{" "}
              {evaluation.unavailableInfo.join(", ")}. Never assume missing criteria
              are waived — verify on the official employer destination.
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
