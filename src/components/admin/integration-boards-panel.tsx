"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type {
  ConnectorProvider,
  IntegrationAuthStatus,
  IntegrationHealthStatus,
  IntegrationMonitoringSummary,
  JobSource,
  ProviderCredentialStatus,
  SourceIntegrationConfig,
} from "@/types/domain";
import {
  connectorProviderLabels,
  formatDateTimeIST,
  integrationAuthStatusLabels,
  integrationHealthLabels,
} from "@/lib/formatters";
import { formatSyncIntervalLabel } from "@/lib/integrations/scheduler";
import { isProviderRestrictedCategory } from "@/lib/integrations/compatibility-matrix";
import {
  runSourceIntegrationSyncAction,
  testSourceIntegrationConnectionAction,
  toggleSourceIntegrationActiveAction,
  upsertSourceIntegrationConfigAction,
} from "@/app/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const CONFIGURABLE_PROVIDERS: ConnectorProvider[] = [
  "greenhouse",
  "lever",
  "ashby",
  "smartrecruiters",
  "jooble_india",
  "adzuna_india",
];

interface IntegrationBoardsPanelProps {
  configs: SourceIntegrationConfig[];
  sources: JobSource[];
  companies: Array<{ id: string; name: string; slug: string }>;
  credentials: ProviderCredentialStatus[];
  monitoring: IntegrationMonitoringSummary;
}

function healthVariant(
  status: IntegrationHealthStatus
): "accent" | "warning" | "danger" | "neutral" {
  switch (status) {
    case "healthy":
      return "accent";
    case "degraded":
    case "awaiting_authorization":
    case "awaiting_credentials":
      return "warning";
    case "unhealthy":
    case "restricted":
      return "danger";
    default:
      return "neutral";
  }
}

export function IntegrationBoardsPanel({
  configs,
  sources,
  companies,
  credentials,
  monitoring,
}: IntegrationBoardsPanelProps) {
  const router = useRouter();
  const permittedSources = React.useMemo(
    () =>
      sources.filter(
        (s) =>
          !isProviderRestrictedCategory(s.sourceCategory) &&
          s.redistributionStatus !== "restricted_no_republication"
      ),
    [sources]
  );
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [sourceId, setSourceId] = React.useState<string>(
    permittedSources[0]?.id ?? ""
  );
  const [companyId, setCompanyId] = React.useState<string>("");
  const [provider, setProvider] = React.useState<ConnectorProvider>("greenhouse");
  const [displayLabel, setDisplayLabel] = React.useState("");
  const [boardIdentifier, setBoardIdentifier] = React.useState("");
  const [regionVariant, setRegionVariant] = React.useState<"global" | "eu" | "in">("global");
  const [publicBoardUrl, setPublicBoardUrl] = React.useState("");
  const [authorizationMethod, setAuthorizationMethod] = React.useState("");
  const [authorizationStatus, setAuthorizationStatus] =
    React.useState<IntegrationAuthStatus>("awaiting_authorization");
  const [confirmAuthorization, setConfirmAuthorization] = React.useState(false);
  const [termsUrl, setTermsUrl] = React.useState("");
  const [syncIntervalMinutes, setSyncIntervalMinutes] = React.useState("360");
  const [maxPagesPerRun, setMaxPagesPerRun] = React.useState("5");
  const [retainRawPayload, setRetainRawPayload] = React.useState(false);
  const [allowFullDescription, setAllowFullDescription] = React.useState(false);
  const [isActive, setIsActive] = React.useState(false);

  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const countsByConfig = React.useMemo(
    () => new Map(monitoring.byConfig.map((b) => [b.configId, b])),
    [monitoring.byConfig]
  );

  const selectedCred = credentials.find((c) => c.provider === provider);
  const isAtsProvider =
    provider === "greenhouse" ||
    provider === "lever" ||
    provider === "ashby" ||
    provider === "smartrecruiters";

  function resetForm() {
    setEditingId(null);
    setSourceId(permittedSources[0]?.id ?? "");
    setCompanyId("");
    setProvider("greenhouse");
    setDisplayLabel("");
    setBoardIdentifier("");
    setRegionVariant("global");
    setPublicBoardUrl("");
    setAuthorizationMethod("");
    setAuthorizationStatus("awaiting_authorization");
    setConfirmAuthorization(false);
    setTermsUrl("");
    setSyncIntervalMinutes("360");
    setMaxPagesPerRun("5");
    setRetainRawPayload(false);
    setAllowFullDescription(false);
    setIsActive(false);
  }

  function startEdit(cfg: SourceIntegrationConfig) {
    setEditingId(cfg.id);
    setSourceId(cfg.sourceId);
    setCompanyId(cfg.companyId ?? "");
    setProvider(cfg.provider);
    setDisplayLabel(cfg.displayLabel);
    setBoardIdentifier(cfg.boardIdentifier ?? "");
    setRegionVariant(cfg.regionVariant);
    setPublicBoardUrl(cfg.publicBoardUrl ?? "");
    setAuthorizationMethod(cfg.authorizationMethod ?? "");
    setAuthorizationStatus(cfg.authorizationStatus);
    setConfirmAuthorization(Boolean(cfg.authorizationConfirmedAt));
    setTermsUrl(cfg.termsUrl ?? "");
    setSyncIntervalMinutes(String(cfg.syncIntervalMinutes));
    setMaxPagesPerRun(String(cfg.maxPagesPerRun));
    setRetainRawPayload(cfg.retainRawPayload);
    setAllowFullDescription(cfg.allowFullDescription);
    setIsActive(cfg.isActive);
    setError(null);
    setNotice(null);
    document
      .getElementById("integration-config-form")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy("save");
    setError(null);
    setNotice(null);

    const res = await upsertSourceIntegrationConfigAction({
      id: editingId,
      sourceId,
      companyId: companyId || null,
      provider,
      displayLabel,
      boardIdentifier: boardIdentifier || null,
      regionVariant,
      publicBoardUrl: publicBoardUrl || null,
      authorizationMethod: authorizationMethod || null,
      authorizationStatus,
      confirmAuthorization,
      termsUrl: termsUrl || null,
      syncIntervalMinutes: Number(syncIntervalMinutes),
      maxPagesPerRun: Number(maxPagesPerRun),
      retainRawPayload,
      allowFullDescription,
      isActive,
    });

    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Unable to save integration configuration.");
      return;
    }

    const wasEdit = Boolean(editingId);
    resetForm();
    setNotice(
      wasEdit
        ? "Integration configuration updated."
        : "Integration board saved (manual sync mode — nothing auto-published)."
    );
    router.refresh();
  }

  async function handleToggle(cfg: SourceIntegrationConfig) {
    setBusy(`toggle:${cfg.id}`);
    setError(null);
    setNotice(null);
    const res = await toggleSourceIntegrationActiveAction(cfg.id, !cfg.isActive);
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Could not change integration status.");
      return;
    }
    setNotice(
      !cfg.isActive
        ? `${cfg.displayLabel} resumed (manual sync ready).`
        : `${cfg.displayLabel} paused.`
    );
    router.refresh();
  }

  async function handleHealthCheck(cfg: SourceIntegrationConfig) {
    setBusy(`test:${cfg.id}`);
    setError(null);
    setNotice(null);
    const res = await testSourceIntegrationConnectionAction(cfg.id);
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Connection test failed.");
    } else if (res.data) {
      setNotice(
        `${cfg.displayLabel}: ${res.data.message} (${res.data.latencyMs} ms)`
      );
    }
    router.refresh();
  }

  async function handleManualSync(cfg: SourceIntegrationConfig) {
    setBusy(`sync:${cfg.id}`);
    setError(null);
    setNotice(null);
    const res = await runSourceIntegrationSyncAction(cfg.id);
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Manual sync failed or blocked.");
    } else if (res.data) {
      const s = res.data.summary;
      setNotice(
        `Sync ${res.data.status}: ${s.jobsFetched} fetched, ${s.jobsEligibleIndia} India, ${s.jobsQuarantinedAmbiguous} ambiguous, ${s.jobsRejectedNonIndia} rejected, ${s.duplicatesDetected} duplicate(s), +${s.intakeRecordsCreated} new intake.`
      );
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Credential readiness banner */}
      <section className="rounded-lg border border-border bg-surface p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-foreground">
            Server-side connector readiness
          </h2>
        </div>
        <p className="mt-1 text-xs text-foreground-muted">
          Secrets live strictly in server environment variables and are never
          stored in PostgreSQL or sent to browser code.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {credentials.map((cred) => (
            <div
              key={cred.provider}
              className="rounded-md border border-border bg-surface-muted/45 p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  {connectorProviderLabels[cred.provider]}
                </span>
                <Badge
                  variant={
                    cred.requiresCredentials && !cred.configured
                      ? "warning"
                      : "accent"
                  }
                >
                  {cred.requiresCredentials
                    ? cred.configured
                      ? "Key set"
                      : "Awaiting key"
                    : "Board opt-in"}
                </Badge>
              </div>
              <p className="mt-1 text-[11px] text-foreground-muted">
                {cred.note}
              </p>
            </div>
          ))}
        </div>
      </section>

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-md border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md border border-accent-border bg-accent-soft px-3.5 py-2.5 text-xs text-accent"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Configured Employer Boards / API Feeds */}
      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="border-b border-border px-4 py-3.5 sm:px-5">
          <h2 className="text-sm font-semibold text-foreground">
            Configured employer boards & API connectors ({configs.length})
          </h2>
          <p className="mt-0.5 text-xs text-foreground-muted">
            Every ingested posting lands in <code className="font-mono">/admin/intake</code>{" "}
            for human review — zero automatic publication.
          </p>
        </div>

        {configs.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-foreground-subtle">
            No employer ATS boards or API integrations configured yet. Use the
            form below only after confirming written authorization or provider
            credentials.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {configs.map((cfg) => {
              const counts = countsByConfig.get(cfg.id);
              return (
                <article key={cfg.id} className="space-y-3 p-4 sm:p-5">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-foreground">
                          {cfg.displayLabel}
                        </h3>
                        <Badge variant={cfg.isActive ? "accent" : "neutral"}>
                          {cfg.isActive ? "Active" : "Paused"}
                        </Badge>
                        <Badge variant={healthVariant(cfg.lastHealthStatus)}>
                          {integrationHealthLabels[cfg.lastHealthStatus]}
                        </Badge>
                      </div>
                      <p className="text-xs text-foreground-muted">
                        {connectorProviderLabels[cfg.provider]}
                        {cfg.boardIdentifier ? (
                          <>
                            {" · "}
                            <code className="font-mono text-[11px]">
                              {cfg.boardIdentifier}
                            </code>
                          </>
                        ) : null}
                        {cfg.companyName ? ` · ${cfg.companyName}` : ""}
                        {` · ${formatSyncIntervalLabel(cfg.syncIntervalMinutes)}`}
                      </p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-foreground-subtle tabular-nums">
                        <span>
                          Auth: {integrationAuthStatusLabels[cfg.authorizationStatus]}
                        </span>
                        <span>Discovered: {counts?.discoveredCount ?? 0}</span>
                        <span>Duplicates: {counts?.duplicateIntakeCount ?? 0}</span>
                        <span>Awaiting review: {counts?.awaitingReviewCount ?? 0}</span>
                        <span>
                          Last success:{" "}
                          {cfg.lastSuccessAt
                            ? formatDateTimeIST(cfg.lastSuccessAt)
                            : "Never"}
                        </span>
                      </div>
                      {cfg.lastErrorMessage ? (
                        <p className="rounded border border-danger-border bg-danger-soft px-2.5 py-1 text-[11px] text-danger">
                          Last failure: {cfg.lastErrorMessage}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy !== null}
                        onClick={() => handleHealthCheck(cfg)}
                      >
                        {busy === `test:${cfg.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>Test</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy !== null || !cfg.isActive}
                        onClick={() => handleManualSync(cfg)}
                      >
                        {busy === `sync:${cfg.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>Sync now</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => startEdit(cfg)}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy !== null}
                        onClick={() => handleToggle(cfg)}
                      >
                        {cfg.isActive ? "Pause" : "Resume"}
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Add / Edit Integration Board Form */}
      <form
        id="integration-config-form"
        onSubmit={handleSubmit}
        className="rounded-lg border border-border bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              {editingId
                ? "Edit employer board / integration"
                : "Configure employer ATS board or authorized API"}
            </h2>
            <p className="mt-0.5 text-xs text-foreground-muted">
              Explicit confirmation is required before enabling synchronization.
              Restricted boards (LinkedIn, Indeed, Naukri, etc.) cannot be added.
            </p>
          </div>
          {editingId ? (
            <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
              Cancel edit
            </Button>
          ) : null}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="int-provider">Connector provider *</Label>
            <select
              id="int-provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value as ConnectorProvider)}
              className="h-10 w-full cursor-pointer rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground"
            >
              {CONFIGURABLE_PROVIDERS.map((p) => (
                <option key={p} value={p}>
                  {connectorProviderLabels[p]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="int-source">Linked discovery source *</Label>
            <select
              id="int-source"
              required
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground"
            >
              {permittedSources.length === 0 ? (
                <option value="">No permitted sources available</option>
              ) : (
                permittedSources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))
              )}
            </select>
            <p className="text-[11px] text-foreground-subtle">
              Restricted platforms (LinkedIn, Indeed, Naukri, Apna, Glassdoor,
              Foundit, Internshala) are excluded.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="int-label">Display label *</Label>
            <Input
              id="int-label"
              required
              value={displayLabel}
              onChange={(e) => setDisplayLabel(e.target.value)}
              placeholder="e.g. Acme India — Greenhouse"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="int-company">Company record (optional)</Label>
            <select
              id="int-company"
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground"
            >
              <option value="">— Multi-employer / select later —</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {isAtsProvider ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="int-board-id">Board identifier / slug *</Label>
                <Input
                  id="int-board-id"
                  required
                  value={boardIdentifier}
                  onChange={(e) => setBoardIdentifier(e.target.value)}
                  placeholder="e.g. acme-india"
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="int-region">Host region</Label>
                <select
                  id="int-region"
                  value={regionVariant}
                  onChange={(e) =>
                    setRegionVariant(e.target.value as "global" | "eu" | "in")
                  }
                  className="h-10 w-full cursor-pointer rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground"
                >
                  <option value="global">Global (default)</option>
                  <option value="eu">EU (Lever EU API)</option>
                  <option value="in">India</option>
                </select>
              </div>
            </>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="int-board-url">Public board URL (optional)</Label>
            <Input
              id="int-board-url"
              type="url"
              value={publicBoardUrl}
              onChange={(e) => setPublicBoardUrl(e.target.value)}
              placeholder="https://boards.greenhouse.io/..."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="int-terms-url">Terms / permission URL (optional)</Label>
            <Input
              id="int-terms-url"
              type="url"
              value={termsUrl}
              onChange={(e) => setTermsUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="int-auth-method">Authorization method</Label>
            <Input
              id="int-auth-method"
              value={authorizationMethod}
              onChange={(e) => setAuthorizationMethod(e.target.value)}
              placeholder="e.g. Written employer opt-in email (Dec 2026)"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="int-interval">Sync interval (min)</Label>
              <Input
                id="int-interval"
                type="number"
                min={60}
                max={10080}
                value={syncIntervalMinutes}
                onChange={(e) => setSyncIntervalMinutes(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="int-pages">Max pages/run</Label>
              <Input
                id="int-pages"
                type="number"
                min={1}
                max={20}
                value={maxPagesPerRun}
                onChange={(e) => setMaxPagesPerRun(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2.5 rounded-md border border-border bg-surface-muted/50 p-4 text-xs">
          {selectedCred?.requiresCredentials && !selectedCred.configured ? (
            <p className="font-medium text-warning">
              Server credentials missing ({selectedCred.envHint}). Configuration
              will be saved as paused / awaiting credentials.
            </p>
          ) : null}

          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              checked={allowFullDescription}
              onChange={(e) => setAllowFullDescription(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border-strong"
            />
            <span className="text-foreground-muted">
              <strong className="text-foreground">Permit full description text</strong>{" "}
              (leave unchecked for snippet-only providers like Jooble/Adzuna)
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              checked={retainRawPayload}
              onChange={(e) => setRetainRawPayload(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border-strong"
            />
            <span className="text-foreground-muted">
              <strong className="text-foreground">Retain raw response payload for audit</strong>{" "}
              (keep unchecked unless terms explicitly permit storage)
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 border-t border-border pt-2.5">
            <input
              type="checkbox"
              checked={confirmAuthorization}
              onChange={(e) => setConfirmAuthorization(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border-strong"
            />
            <span className="text-foreground-muted">
              <strong className="text-foreground">
                I confirm authorization & redistribution terms have been verified
              </strong>{" "}
              for this employer board or licensed API.
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              checked={isActive}
              disabled={!confirmAuthorization || Boolean(selectedCred?.requiresCredentials && !selectedCred.configured)}
              onChange={(e) => setIsActive(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border-strong disabled:opacity-50"
            />
            <span className="text-foreground-muted">
              <strong className="text-foreground">Enable manual synchronization</strong>{" "}
              (still never auto-publishes; continuous background polling stays off)
            </span>
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-1.5 text-[11px] text-foreground-subtle">
            <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            All synced jobs route to Intake review queue first.
          </p>
          <Button type="submit" disabled={busy !== null}>
            {busy === "save" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{editingId ? "Update board" : "Save board config"}</span>
          </Button>
        </div>
      </form>
    </div>
  );
}
