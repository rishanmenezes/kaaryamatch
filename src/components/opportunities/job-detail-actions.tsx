"use client";

import { Bookmark, Columns2, Link as LinkIcon, Printer, Share2 } from "lucide-react";
import type { SavedOpportunitySnapshot } from "@/components/opportunities/candidate-workspace-provider";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import { useToast } from "@/components/shared/toast-provider";
import { Button } from "@/components/ui/button";

interface JobDetailActionsProps {
  snapshot: SavedOpportunitySnapshot;
}

export function JobDetailActions({ snapshot }: JobDetailActionsProps) {
  const { isSaved, isCompared, toggleSaved, toggleCompare } =
    useCandidateWorkspace();
  const { notify } = useToast();

  const saved = isSaved(snapshot.id);
  const compared = isCompared(snapshot.id);

  async function copyUrl() {
    const url = window.location.href;
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      notify("Listing link copied to clipboard", "accent");
    }
  }

  async function shareListing() {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${snapshot.title} — ${snapshot.companyName}`,
          url: window.location.href,
        });
        return;
      } catch {
        // User cancelled share sheet
        return;
      }
    }
    await copyUrl();
  }

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant={saved ? "accent" : "outline"}
        size="sm"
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
        onClick={() => toggleCompare(snapshot)}
      >
        <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{compared ? "In compare" : "Compare"}</span>
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={copyUrl}
        aria-label="Copy listing link"
        className="px-2.5"
      >
        <LinkIcon className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Copy link</span>
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={shareListing}
        aria-label="Share listing"
        className="px-2.5"
      >
        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Share</span>
      </Button>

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
