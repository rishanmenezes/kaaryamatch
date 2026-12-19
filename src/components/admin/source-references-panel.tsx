"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  Loader2,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import type { JobSource, SourceAccessMethod } from "@/types/domain";
import { accessMethodLabels, formatDateIST } from "@/lib/formatters";
import {
  addSourceReferenceAction,
  removeSourceReferenceAction,
  setPrimarySourceReferenceAction,
} from "@/app/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SourceReferencesPanelProps {
  opportunityId: string;
  defaultApplicationUrl: string;
  sources: JobSource[];
  references: Array<{
    id: string;
    sourceId: string;
    sourceName: string;
    sourceAccessMethod: SourceAccessMethod;
    externalJobId: string | null;
    sourceUrl: string;
    applicationUrl: string;
    isPrimary: boolean;
    sourcePostedAt: string | null;
    notes: string | null;
    discoveredAt: string;
    lastVerifiedAt: string;
  }>;
}

export function SourceReferencesPanel({
  opportunityId,
  defaultApplicationUrl,
  sources,
  references,
}: SourceReferencesPanelProps) {
  const router = useRouter();
  const [sourceId, setSourceId] = React.useState(sources[0]?.id ?? "");
  const [externalJobId, setExternalJobId] = React.useState("");
  const [sourceUrl, setSourceUrl] = React.useState("");
  const [applicationUrl, setApplicationUrl] = React.useState(
    defaultApplicationUrl
  );
  const [sourcePostedAt, setSourcePostedAt] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [isPrimary, setIsPrimary] = React.useState(references.length === 0);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setBusy("add");
    setError(null);

    const res = await addSourceReferenceAction({
      opportunityId,
      sourceId,
      externalJobId,
      sourceUrl,
      applicationUrl,
      isPrimary,
      sourcePostedAt,
      notes,
    });

    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Unable to attach source reference.");
      return;
    }

    setExternalJobId("");
    setSourceUrl("");
    setSourcePostedAt("");
    setNotes("");
    setIsPrimary(false);
    router.refresh();
  }

  async function handleSetPrimary(refId: string) {
    setBusy(refId);
    setError(null);
    const res = await setPrimarySourceReferenceAction(opportunityId, refId);
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Failed to update primary source.");
      return;
    }
    router.refresh();
  }

  async function handleRemove(refId: string) {
    setBusy(refId);
    setError(null);
    const res = await removeSourceReferenceAction(opportunityId, refId);
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Failed to remove source reference.");
      return;
    }
    router.refresh();
  }

  return (
    <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Source References ({references.length})
          </h2>
          <p className="mt-0.5 text-xs text-foreground-muted">
            Attach multiple permitted references (e.g., Company Career Page,
            LinkedIn, Indeed, Naukri manual references) to this single canonical
            opening. Source attribution stays separate from the official
            application URL.
          </p>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-md border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="mt-4 divide-y divide-border rounded-md border border-border">
        {references.length === 0 ? (
          <p className="p-4 text-xs italic text-foreground-subtle">
            No source references attached yet. Add at least one verified source below.
          </p>
        ) : (
          references.map((ref) => (
            <div
              key={ref.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {ref.sourceName}
                  </span>
                  {ref.isPrimary ? (
                    <Badge variant="accent">Primary</Badge>
                  ) : null}
                  <Badge variant="outline">
                    {accessMethodLabels[ref.sourceAccessMethod]}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground-muted">
                  <a
                    href={ref.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-accent hover:underline"
                  >
                    <span>Source URL</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                  <a
                    href={ref.applicationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-foreground-muted hover:text-foreground hover:underline"
                  >
                    <span>Apply URL</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                  {ref.externalJobId ? (
                    <span className="font-mono text-[11px]">
                      Req ID: {ref.externalJobId}
                    </span>
                  ) : null}
                </div>

                <p className="text-[11px] tabular-nums text-foreground-subtle">
                  Discovered {formatDateIST(ref.discoveredAt)} · Verified{" "}
                  {formatDateIST(ref.lastVerifiedAt)}
                  {ref.sourcePostedAt
                    ? ` · Source posted ${formatDateIST(ref.sourcePostedAt)}`
                    : ""}
                </p>
                {ref.notes ? (
                  <p className="text-xs text-foreground-muted">{ref.notes}</p>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {!ref.isPrimary ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy !== null}
                    onClick={() => handleSetPrimary(ref.id)}
                  >
                    <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Make primary</span>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={busy !== null}
                  aria-label="Remove source reference"
                  onClick={() => handleRemove(ref.id)}
                  className="text-danger hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {sources.length > 0 ? (
        <form onSubmit={handleAdd} className="mt-5 space-y-4 border-t border-border pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-subtle">
            Add another source reference
          </h3>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ref-source">Source platform *</Label>
              <select
                id="ref-source"
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                required
                className="h-10 w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground cursor-pointer"
              >
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ref-ext-id">Requisition / External ID</Label>
              <Input
                id="ref-ext-id"
                value={externalJobId}
                onChange={(e) => setExternalJobId(e.target.value)}
                placeholder="Optional ID for duplicate matching"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ref-source-url">Original source URL *</Label>
              <Input
                id="ref-source-url"
                type="url"
                required
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ref-app-url">Official employer apply URL *</Label>
              <Input
                id="ref-app-url"
                type="url"
                required
                value={applicationUrl}
                onChange={(e) => setApplicationUrl(e.target.value)}
                placeholder="https://careers..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ref-posted-at">Source posted date (optional)</Label>
              <Input
                id="ref-posted-at"
                type="date"
                value={sourcePostedAt}
                onChange={(e) => setSourcePostedAt(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ref-notes">Attribution note (optional)</Label>
              <Input
                id="ref-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Verified manually on career portal"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id="ref-primary"
                checked={isPrimary}
                onCheckedChange={(v) => setIsPrimary(v === true)}
              />
              <Label htmlFor="ref-primary" className="text-xs font-normal cursor-pointer">
                Set as primary attributed source
              </Label>
            </div>

            <Button type="submit" size="sm" disabled={busy !== null}>
              {busy === "add" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Attach reference</span>
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-4 text-xs text-foreground-subtle">
          Add at least one source under{" "}
          <span className="font-medium text-foreground">Sources</span> before
          attaching references.
        </p>
      )}
    </section>
  );
}
