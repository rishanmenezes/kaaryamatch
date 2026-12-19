"use client";

import * as React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { OpportunityCardView } from "@/types/domain";
import {
  cardViewToMatchInput,
  evaluateOpportunityMatch,
  type OpportunityMatchEvaluation,
} from "@/lib/candidate/matching-engine";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import { Badge } from "@/components/ui/badge";

export function JobCardMatchBadge({
  item,
  evaluationOverride,
}: {
  item: OpportunityCardView;
  evaluationOverride?: OpportunityMatchEvaluation | null;
}) {
  const { candidatePreferences, hasPreferences } = useCandidateWorkspace();
  const [expanded, setExpanded] = React.useState(false);

  const evaluation = React.useMemo(() => {
    if (evaluationOverride) return evaluationOverride;
    return hasPreferences
      ? evaluateOpportunityMatch(
          candidatePreferences,
          cardViewToMatchInput(item)
        )
      : null;
  }, [evaluationOverride, candidatePreferences, hasPreferences, item]);

  if (!evaluation) return null;

  const variant =
    evaluation.eligibilityStatus === "likely_eligible"
      ? "accent"
      : evaluation.eligibilityStatus === "does_not_match"
        ? "danger"
        : "warning";

  const shortLabel =
    evaluation.eligibilityStatus === "likely_eligible"
      ? "Likely eligible"
      : evaluation.eligibilityStatus === "does_not_match"
        ? "Check requirement"
        : "Potential match";

  return (
    <div className="relative z-10 mt-2.5 rounded-md border border-border bg-surface-muted/45 px-2.5 py-2 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <Badge variant={variant}>{shortLabel}</Badge>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
          aria-expanded={expanded}
          className="inline-flex cursor-pointer items-center gap-0.5 font-medium text-accent hover:underline"
        >
          <span>{expanded ? "Hide fit" : "Why this matches"}</span>
          {expanded ? (
            <ChevronUp className="h-3 w-3" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3 w-3" aria-hidden="true" />
          )}
        </button>
      </div>

      {expanded ? (
        <div className="mt-2 space-y-1.5 border-t border-border pt-2 text-foreground-muted">
          <p className="text-[11px]">{evaluation.eligibilityDescription}</p>
          {evaluation.summaryPoints.slice(0, 4).map((pt, idx) => (
            <p key={idx} className="leading-snug">
              • {pt}
            </p>
          ))}
          {evaluation.skillsGap.missingRequired.length > 0 ? (
            <p className="text-warning">
              Missing required skill(s):{" "}
              {evaluation.skillsGap.missingRequired.join(", ")}
            </p>
          ) : null}
          {evaluation.unavailableInfo.length > 0 ? (
            <p className="text-foreground-subtle">
              Not disclosed: {evaluation.unavailableInfo.join(", ")}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
