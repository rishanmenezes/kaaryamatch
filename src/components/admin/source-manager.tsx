"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
} from "lucide-react";
import type {
  IntegrationMonitoringSummary,
  JobSource,
  ProviderCredentialStatus,
  SourceAccessMethod,
  SourceCategory,
  SourceIntegrationConfig,
  SourcePermissionReview,
  SourceRedistributionStatus,
  SourceSyncRunRecord,
} from "@/types/domain";
import { IntegrationBoardsPanel } from "@/components/admin/integration-boards-panel";
import { SyncMonitoringPanel } from "@/components/admin/sync-monitoring-panel";
import { CompatibilityMatrixPanel } from "@/components/admin/compatibility-matrix-panel";
import {
  accessMethodLabels,
  formatDateIST,
  formatDateTimeIST,
  redistributionStatusLabels,
  sourceCategoryLabels,
} from "@/lib/formatters";
import {
  SOURCE_CATEGORIES,
  SOURCE_REDISTRIBUTION_STATUSES,
  assessSourceGovernance,
} from "@/lib/intelligence/source-governance";
import { slugify } from "@/lib/utils";
import {
  toggleJobSourceActiveAction,
  upsertJobSourceAction,
} from "@/app/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const ACCESS_METHODS: SourceAccessMethod[] = [
  "manual_curation",
  "employer_integration",
  "public_api",
  "authorized_feed",
  "licensed_provider",
];

type SourcesTab = "sources" | "integrations" | "monitoring" | "matrix";

interface SourceManagerProps {
  sources: JobSource[];
  companies: Array<{ id: string; name: string; slug: string }>;
  reviews: SourcePermissionReview[];
  integrations: SourceIntegrationConfig[];
  syncRuns: SourceSyncRunRecord[];
  monitoring: IntegrationMonitoringSummary;
  credentials: ProviderCredentialStatus[];
  hasCronSecret: boolean;
}

export function SourceManager({
  sources,
  companies,
  reviews,
  integrations,
  syncRuns,
  monitoring,
  credentials,
  hasCronSecret,
}: SourceManagerProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<SourcesTab>("sources");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [name, setName] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [accessMethod, setAccessMethod] =
    React.useState<SourceAccessMethod>("manual_curation");
  const [sourceCategory, setSourceCategory] = React.useState<SourceCategory>(
    "company_career_page"
  );
  const [redistributionStatus, setRedistributionStatus] =
    React.useState<SourceRedistributionStatus>("permission_required");
  const [websiteUrl, setWebsiteUrl] = React.useState("");
  const [attributionLabel, setAttributionLabel] = React.useState("");
  const [termsReferenceUrl, setTermsReferenceUrl] = React.useState("");
  const [adminNotes, setAdminNotes] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const sourceNameMap = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const s of sources) m.set(s.id, s.name);
    return m;
  }, [sources]);

  const latestNotesBySource = React.useMemo(() => {
    const m = new Map<string, SourcePermissionReview>();
    for (const r of reviews) {
      if (!m.has(r.sourceId)) m.set(r.sourceId, r);
    }
    return m;
  }, [reviews]);

  const formAssessment = assessSourceGovernance(
    sourceCategory,
    redistributionStatus
  );

  function resetForm() {
    setEditingId(null);
    setName("");
    setSlug("");
    setAccessMethod("manual_curation");
    setSourceCategory("company_career_page");
    setRedistributionStatus("permission_required");
    setWebsiteUrl("");
    setAttributionLabel("");
    setTermsReferenceUrl("");
    setAdminNotes("");
  }

  function startEdit(src: JobSource) {
    setEditingId(src.id);
    setName(src.name);
    setSlug(src.slug);
    setAccessMethod(src.accessMethod);
    setSourceCategory(src.sourceCategory ?? "other_permitted");
    setRedistributionStatus(src.redistributionStatus ?? "permission_required");
    setWebsiteUrl(src.websiteUrl);
    setAttributionLabel(src.attributionLabel);
    setTermsReferenceUrl(src.termsReferenceUrl ?? "");
    setAdminNotes(latestNotesBySource.get(src.id)?.adminNotes ?? "");
    setError(null);
    setSuccess(null);
    const el = document.getElementById("source-governance-form");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy("save");
    setError(null);
    setSuccess(null);

    const existing = editingId ? sources.find((s) => s.id === editingId) : null;
    const res = await upsertJobSourceAction({
      id: editingId,
      name,
      slug,
      accessMethod,
      sourceCategory,
      redistributionStatus,
      websiteUrl,
      attributionLabel,
      termsReferenceUrl,
      adminNotes,
      isActive: existing ? existing.isActive : true,
    });

    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Unable to save source.");
      return;
    }

    const wasEdit = Boolean(editingId);
    resetForm();
    setSuccess(
      wasEdit
        ? "Source permissions updated and logged in private review history."
        : "Source added with permission review logged."
    );
    router.refresh();
  }

  async function handleToggle(source: JobSource) {
    setBusy(source.id);
    setError(null);
    const res = await toggleJobSourceActiveAction(source.id, !source.isActive);
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Failed to update source.");
      return;
    }
    router.refresh();
  }

  const tabs: Array<{ id: SourcesTab; label: string; count?: number }> = [
    { id: "sources", label: "Sources & Rights", count: sources.length },
    { id: "integrations", label: "Employer Boards & APIs", count: integrations.length },
    { id: "monitoring", label: "Sync Monitoring", count: syncRuns.length },
    { id: "matrix", label: "Compatibility Matrix" },
  ];

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Source management sections"
        className="flex flex-wrap gap-1.5 rounded-lg border border-border bg-surface p-1.5"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={
                isActive
                  ? "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-accent-border bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent transition-colors"
                  : "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-transparent px-3 py-1.5 text-xs font-medium text-foreground-muted transition-colors hover:bg-muted hover:text-foreground"
              }
            >
              <span>{tab.label}</span>
              {tab.count !== undefined ? (
                <span className="rounded bg-surface/80 px-1.5 py-0.5 text-[10px] tabular-nums text-foreground-subtle">
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {activeTab === "integrations" ? (
        <IntegrationBoardsPanel
          configs={integrations}
          sources={sources}
          companies={companies}
          credentials={credentials}
          monitoring={monitoring}
        />
      ) : null}

      {activeTab === "monitoring" ? (
        <SyncMonitoringPanel
          summary={monitoring}
          runs={syncRuns}
          hasCronSecret={hasCronSecret}
        />
      ) : null}

      {activeTab === "matrix" ? <CompatibilityMatrixPanel /> : null}

      {activeTab === "sources" ? (
        <>
      {/* Compliance banner */}
      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-surface p-4 text-xs text-foreground-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        <p>
          Public visibility does <strong className="text-foreground">not</strong>{" "}
          imply permission to copy or republish full job descriptions. Automated
          scraping of LinkedIn, Indeed, Glassdoor, Naukri, Apna, Foundit, and
          Internshala is strictly prohibited without explicit written
          authorization. Administrator notes are stored privately inside{" "}
          <code className="font-mono">source_permission_reviews</code> (never
          exposed publicly).
        </p>
      </div>

      {/* Sources table & mobile cards */}
      <div className="overflow-hidden rounded-lg border border-border bg-surface">
        {sources.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-foreground-subtle">
            No job sources registered yet. Run{" "}
            <code className="font-mono">supabase/seed_reference_data.sql</code>{" "}
            or add a source below.
          </div>
        ) : (
          <>
            <div className="divide-y divide-border lg:hidden">
              {sources.map((src) => {
                const cat = src.sourceCategory ?? "other_permitted";
                const rights = src.redistributionStatus ?? "permission_required";
                const assess = assessSourceGovernance(cat, rights);
                return (
                  <div key={src.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">{src.name}</p>
                        <p className="truncate font-mono text-[11px] text-foreground-subtle">
                          {src.slug} · {sourceCategoryLabels[cat]}
                        </p>
                      </div>
                      <Badge variant={src.isActive ? "accent" : "neutral"}>
                        {src.isActive ? "Active" : "Paused"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <Badge variant={assess.badgeVariant}>
                        {redistributionStatusLabels[rights]}
                      </Badge>
                      <Badge variant="outline">
                        {accessMethodLabels[src.accessMethod]}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-foreground-subtle">
                      Last reviewed:{" "}
                      {src.lastPermissionsReviewAt
                        ? formatDateIST(src.lastPermissionsReviewAt)
                        : "Not yet reviewed"}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => startEdit(src)}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Review / Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy !== null}
                        onClick={() => handleToggle(src)}
                      >
                        {src.isActive ? "Pause" : "Activate"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wider text-foreground-subtle">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Source & Category</th>
                    <th className="px-4 py-3 font-semibold">Acquisition</th>
                    <th className="px-4 py-3 font-semibold">Redistribution Rights</th>
                    <th className="px-4 py-3 font-semibold">Last Reviewed</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sources.map((src) => {
                    const cat = src.sourceCategory ?? "other_permitted";
                    const rights =
                      src.redistributionStatus ?? "permission_required";
                    const assess = assessSourceGovernance(cat, rights);
                    return (
                      <tr key={src.id} className="hover:bg-surface-muted/40">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <p className="font-medium text-foreground">
                              {src.name}
                            </p>
                            <a
                              href={src.websiteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${src.name}`}
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-foreground-subtle hover:bg-muted hover:text-accent"
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          </div>
                          <p className="text-[11px] text-foreground-subtle">
                            {sourceCategoryLabels[cat]} ·{" "}
                            <span className="font-mono">{src.slug}</span>
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="outline">
                            {accessMethodLabels[src.accessMethod]}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={assess.badgeVariant}>
                            {redistributionStatusLabels[rights]}
                          </Badge>
                          {src.termsReferenceUrl ? (
                            <div className="mt-1">
                              <a
                                href={src.termsReferenceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
                              >
                                <span>Terms URL</span>
                                <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                              </a>
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums text-foreground-muted">
                          {src.lastPermissionsReviewAt
                            ? formatDateIST(src.lastPermissionsReviewAt)
                            : "Unreviewed"}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={src.isActive ? "accent" : "neutral"}>
                            {src.isActive ? "Active" : "Paused"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => startEdit(src)}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Review</span>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busy !== null}
                              onClick={() => handleToggle(src)}
                            >
                              {src.isActive ? "Pause" : "Activate"}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Add / Edit / Permission Review Form */}
      <form
        id="source-governance-form"
        onSubmit={handleSubmit}
        className="rounded-lg border border-border bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              {editingId
                ? "Review & update source permissions"
                : "Add permitted source platform"}
            </h2>
            <p className="mt-0.5 text-xs text-foreground-muted">
              Every save logs a timestamped entry inside the private permission
              review audit trail.
            </p>
          </div>
          {editingId ? (
            <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
              Cancel edit
            </Button>
          ) : null}
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-md border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        {success ? (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-md border border-accent-border bg-accent-soft px-3.5 py-2.5 text-xs text-accent"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{success}</span>
          </div>
        ) : null}

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="src-name">Display name *</Label>
            <Input
              id="src-name"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!editingId) setSlug(slugify(e.target.value));
              }}
              placeholder="e.g. Greenhouse Careers (Employer)"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="src-slug">Slug *</Label>
            <Input
              id="src-slug"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="src-category">Source category *</Label>
            <select
              id="src-category"
              value={sourceCategory}
              onChange={(e) =>
                setSourceCategory(e.target.value as SourceCategory)
              }
              className="h-10 w-full cursor-pointer rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground"
            >
              {SOURCE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {sourceCategoryLabels[c]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="src-rights">Redistribution permission *</Label>
            <select
              id="src-rights"
              value={redistributionStatus}
              onChange={(e) =>
                setRedistributionStatus(
                  e.target.value as SourceRedistributionStatus
                )
              }
              className="h-10 w-full cursor-pointer rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground"
            >
              {SOURCE_REDISTRIBUTION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {redistributionStatusLabels[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="src-method">Permitted acquisition method *</Label>
            <select
              id="src-method"
              value={accessMethod}
              onChange={(e) =>
                setAccessMethod(e.target.value as SourceAccessMethod)
              }
              className="h-10 w-full cursor-pointer rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground"
            >
              {ACCESS_METHODS.map((m) => (
                <option key={m} value={m}>
                  {accessMethodLabels[m]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="src-attr">Attribution label *</Label>
            <Input
              id="src-attr"
              required
              value={attributionLabel}
              onChange={(e) => setAttributionLabel(e.target.value)}
              placeholder="e.g. Direct employer portal"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="src-url">Platform website URL *</Label>
            <Input
              id="src-url"
              type="url"
              required
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="src-terms">Terms / permission URL (optional)</Label>
            <Input
              id="src-terms"
              type="url"
              value={termsReferenceUrl}
              onChange={(e) => setTermsReferenceUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="src-notes">Private administrator compliance notes</Label>
            <textarea
              id="src-notes"
              rows={4}
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="Record terms review findings, written approval dates, or link-only restrictions. Stored privately and never exposed publicly."
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-foreground"
            />
          </div>
        </div>

        <div className="mt-4 rounded-md border border-border bg-surface-muted/60 p-3 text-xs text-foreground-muted">
          <strong className="text-foreground">Policy guidance:</strong>{" "}
          {formAssessment.guidance}
        </div>

        <div className="mt-5 flex justify-end">
          <Button type="submit" disabled={busy !== null}>
            {busy === "save" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{editingId ? "Save review & update" : "Add source"}</span>
          </Button>
        </div>
      </form>

      {/* Private Permission Review Log */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-foreground">
          Private permission review log ({reviews.length})
        </h2>
        <p className="mt-0.5 text-xs text-foreground-muted">
          Append-only governance history visible exclusively to AAL2-verified
          administrators.
        </p>

        {reviews.length === 0 ? (
          <p className="mt-4 text-xs italic text-foreground-subtle">
            No permission reviews recorded yet. Click Review on any source above
            to log its first compliance review.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border rounded-md border border-border">
            {reviews.slice(0, 20).map((r) => (
              <li
                key={r.id}
                className="flex flex-col gap-1.5 p-3.5 text-xs sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">
                      {sourceNameMap.get(r.sourceId) ?? "Source"}
                    </span>
                    <Badge variant="outline">
                      {sourceCategoryLabels[r.sourceCategory]}
                    </Badge>
                    <Badge
                      variant={
                        assessSourceGovernance(
                          r.sourceCategory,
                          r.redistributionStatus
                        ).badgeVariant
                      }
                    >
                      {redistributionStatusLabels[r.redistributionStatus]}
                    </Badge>
                  </div>
                  {r.adminNotes ? (
                    <p className="text-foreground-muted">{r.adminNotes}</p>
                  ) : null}
                </div>
                <span className="shrink-0 tabular-nums text-foreground-subtle">
                  {formatDateTimeIST(r.reviewedAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
        </>
      ) : null}
    </div>
  );
}
