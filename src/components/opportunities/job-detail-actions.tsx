"use client";

import { Bookmark, Columns2, Printer } from "lucide-react";
import type { SavedOpportunitySnapshot } from "@/components/opportunities/candidate-workspace-provider";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import { ShareOpportunityButton } from "@/components/opportunities/share-opportunity-button";
import { employmentTypeLabels } from "@/lib/formatters";
import { Button } from "@/components/ui/button";

interface JobDetailActionsProps {
  snapshot: SavedOpportunitySnapshot;
  summary?: string | null;
}

export function JobDetailActions({ snapshot, summary }: JobDetailActionsProps) {
  const { isSaved, isCompared, toggleSaved, toggleCompare } =
    useCandidateWorkspace();

  const saved = isSaved(snapshot.id);
  const compared = isCompared(snapshot.id);

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant={saved ? "accent" : "outline"}
        size="sm"
        aria-pressed={saved}
        onClick={() => toggleSaved(snapshot)}
      >
        <Bookmark
          className={`h-3.5 w-3.5 ${saved ? "fill-current" : ""}`}
          aria-hidden="true"
        />
        <span>{saved ? "Saved" : "Save"}</span>
      </Button>

      <Button
        type="button"
        variant={compared ? "accent" : "outline"}
        size="sm"
        aria-pressed={compared}
        onClick={() => toggleCompare(snapshot)}
      >
        <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{compared ? "In compare" : "Compare"}</span>
      </Button>

      <ShareOpportunityButton
        slug={snapshot.slug}
        title={snapshot.title}
        companyName={snapshot.companyName}
        summary={summary}
        locationText={snapshot.locationText}
        employmentTypeLabel={employmentTypeLabels[snapshot.employmentType]}
      />

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => window.print()}
        className="hidden sm:inline-flex"
      >
        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Print</span>
      </Button>
    </div>
  );
}
