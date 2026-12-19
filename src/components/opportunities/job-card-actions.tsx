"use client";

import { Bookmark, Columns2 } from "lucide-react";
import type { OpportunityCardView } from "@/types/domain";
import {
  toSavedSnapshot,
  useCandidateWorkspace,
} from "@/components/opportunities/candidate-workspace-provider";
import { cn } from "@/lib/utils";

interface JobCardActionsProps {
  item: OpportunityCardView;
  compact?: boolean;
}

export function JobCardActions({ item, compact = false }: JobCardActionsProps) {
  const { isSaved, isCompared, toggleSaved, toggleCompare } =
    useCandidateWorkspace();
  const saved = isSaved(item.id);
  const compared = isCompared(item.id);

  function handleSave(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    toggleSaved(toSavedSnapshot(item));
  }

  function handleCompare(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    toggleCompare(toSavedSnapshot(item));
  }

  return (
    <div className="relative z-10 flex items-center gap-1">
      {!compact ? (
        <button
          type="button"
          onClick={handleCompare}
          aria-pressed={compared}
          aria-label={
            compared
              ? `Remove ${item.title} from comparison`
              : `Compare ${item.title}`
          }
          title={compared ? "Remove from comparison" : "Compare side by side"}
          className={cn(
            "inline-flex h-9 w-9 items-center justify-center rounded-md border transition-colors cursor-pointer sm:h-8 sm:w-8",
            compared
              ? "border-accent-border bg-accent-soft text-accent"
              : "border-transparent text-foreground-subtle hover:border-border hover:bg-muted hover:text-foreground"
          )}
        >
          <Columns2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
        </button>
      ) : null}

      <button
        type="button"
        onClick={handleSave}
        aria-pressed={saved}
        aria-label={
          saved ? `Remove ${item.title} from saved jobs` : `Save ${item.title}`
        }
        title={saved ? "Saved locally — click to remove" : "Save locally (no login)"}
        className={cn(
          "inline-flex h-9 w-9 items-center justify-center rounded-md border transition-colors cursor-pointer sm:h-8 sm:w-8",
          saved
            ? "border-accent-border bg-accent-soft text-accent"
            : "border-transparent text-foreground-subtle hover:border-border hover:bg-muted hover:text-foreground"
        )}
      >
        <Bookmark
          className={cn("h-4 w-4 sm:h-3.5 sm:h-3.5", saved && "fill-current")}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
