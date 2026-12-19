"use client";

import * as React from "react";
import { BookmarkPlus, Check } from "lucide-react";
import type { OpportunityQuery } from "@/lib/filters";
import {
  criteriaFromOpportunityQuery,
  summarizeSavedSearchCriteria,
} from "@/lib/candidate/engagement";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function SaveSearchButton({ query }: { query: OpportunityQuery }) {
  const { saveSearch } = useCandidateWorkspace();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [savedNotice, setSavedNotice] = React.useState(false);

  const criteria = React.useMemo(() => criteriaFromOpportunityQuery(query), [query]);
  const summaryTags = React.useMemo(
    () => summarizeSavedSearchCriteria(criteria),
    [criteria]
  );

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setSavedNotice(false);
      if (!name) {
        const defaultName =
          summaryTags.length > 0
            ? summaryTags.slice(0, 2).join(" · ").replaceAll('"', "")
            : "All India jobs";
        setName(defaultName.slice(0, 80));
      }
    }
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const record = saveSearch(name, criteria);
    if (record) {
      setSavedNotice(true);
      setOpen(false);
      setName("");
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
          {savedNotice ? (
            <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          ) : (
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Save search</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Save search locally</DialogTitle>
          <DialogDescription>
            Stores only public search filters in your browser — no account needed.
            Private candidate preferences (college, scores, backlogs) are never
            included in saved search URLs.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="save-search-name"
              className="mb-1.5 block text-xs font-medium text-foreground"
            >
              Search name
            </label>
            <Input
              id="save-search-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Bengaluru Fresher Backend"
              maxLength={100}
              required
            />
          </div>

          <div className="rounded-md border border-border bg-surface-muted/60 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-foreground-subtle">
              Included public filters
            </p>
            {summaryTags.length === 0 ? (
              <p className="mt-1 text-xs text-foreground-muted">
                All published opportunities (no active filters).
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {summaryTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-border bg-surface px-2 py-0.5 text-[11px] text-foreground-muted"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Save locally
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
