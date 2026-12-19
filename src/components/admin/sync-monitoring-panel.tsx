"use client";

import * as React from "react";
import { Activity, Clock, ShieldCheck } from "lucide-react";
import type {
  IntegrationMonitoringSummary,
  SourceSyncRunRecord,
  SyncRunStatus,
} from "@/types/domain";
import {
  connectorProviderLabels,
  formatDateTimeIST,
  syncRunStatusLabels,
  syncRunTriggerLabels,
} from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";

interface SyncMonitoringPanelProps {
  summary: IntegrationMonitoringSummary;
  runs: SourceSyncRunRecord[];
  hasCronSecret: boolean;
}

function runBadgeVariant(
  status: SyncRunStatus
): "accent" | "warning" | "danger" | "neutral" {
  switch (status) {
    case "succeeded":
      return "accent";
    case "partial":
    case "running":
    case "skipped":
      return "warning";
    case "failed":
    case "blocked":
      return "danger";
    default:
      return "neutral";
  }
}

export function SyncMonitoringPanel({
  summary,
  runs,
  hasCronSecret,
}: SyncMonitoringPanelProps) {
  const statCards = [
    {
      label: "Active connectors",
      value: summary.activeConnectorsCount,
      sub: `${summary.totalConfiguredCount} total configured`,
    },
    {
      label: "Successful syncs",
      value: summary.successfulRunsCount,
      sub: `${summary.failedRunsCount} failed · ${summary.blockedOrSkippedRunsCount} blocked/skipped`,
    },
    {
      label: "Requests consumed",
      value: summary.requestsConsumed,
      sub: `${summary.rateLimitEvents} rate-limit event(s)`,
    },
    {
      label: "Jobs discovered",
      value: summary.jobsDiscovered,
      sub: `${summary.jobsEligibleIndia} India · ${summary.jobsQuarantinedAmbiguous} ambiguous · ${summary.jobsRejectedNonIndia} non-India`,
    },
    {
      label: "Duplicates detected",
      value: summary.duplicatesDetected,
      sub: "Flagged for human decision",
    },
    {
      label: "Intake generated",
      value: summary.intakeRecordsCreated + summary.intakeRecordsUpdated,
      sub: `${summary.intakeRecordsCreated} created · ${summary.intakeRecordsUpdated} updated`,
    },
    {
      label: "Awaiting review",
      value: summary.jobsAwaitingReviewCount,
      sub: "Zero auto-published",
    },
    {
      label: "Last successful sync",
      value: summary.lastSuccessfulSyncAt
        ? formatDateTimeIST(summary.lastSuccessfulSyncAt)
        : "None yet",
      sub: "Live database timestamp",
      isText: true,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-surface p-4 text-xs text-foreground-muted">
        <Activity
          className="mt-0.5 h-4 w-4 shrink-0 text-accent"
          aria-hidden="true"
        />
        <p>
          All counts reflect live PostgreSQL ingestion telemetry strictly from{" "}
          <code className="font-mono">source_sync_runs</code> and{" "}
          <code className="font-mono">job_intake_records</code>. External
          platform inventory totals are never reported as KaaryaMatch
          coverage.
        </p>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="rounded-lg border border-border bg-surface p-4"
          >
            <p className="text-xs font-medium text-foreground-subtle">
              {card.label}
            </p>
            <p
              className={
                card.isText
                  ? "mt-1.5 text-sm font-semibold tabular-nums text-foreground"
                  : "mt-1 text-2xl font-semibold tabular-nums text-foreground"
              }
            >
              {card.value}
            </p>
            <p className="mt-1 text-[11px] text-foreground-muted">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Scheduling Architecture Info */}
      <div className="rounded-lg border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-foreground">
              Scheduling & Polling Posture
            </h2>
          </div>
          <Badge variant={hasCronSecret ? "warning" : "neutral"}>
            {hasCronSecret ? "Cron secret present (manual mode)" : "Manual sync only"}
          </Badge>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-foreground-muted">
          Continuous background polling is intentionally{" "}
          <strong className="text-foreground">disabled</strong> by default to
          avoid unauthorized API calls or unnecessary paid infrastructure. Each
          authorized board stores its configured sync interval (60–10080 min) and
          single-flight lock (<code className="font-mono">idx_source_sync_runs_single_running</code>)
          so future scheduled runs via Supabase <code className="font-mono">pg_cron</code>{" "}
          or platform cron remain idempotent.
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-foreground-subtle">
          <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          Run history revokes DELETE from authenticated roles so sync records stay auditable.
        </p>
      </div>

      {/* Run history table / mobile cards */}
      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="border-b border-border px-4 py-3.5 sm:px-5">
          <h2 className="text-sm font-semibold text-foreground">
            Sync & health-check run history ({runs.length})
          </h2>
          <p className="mt-0.5 text-xs text-foreground-muted">
            API keys and authorization tokens are redacted before logging.
          </p>
        </div>

        {runs.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-foreground-subtle">
            No synchronization runs or health checks recorded yet. Configure an
            authorized employer board under Employer Boards & APIs to run a
            connection test.
          </div>
        ) : (
          <>
            <div className="divide-y divide-border lg:hidden">
              {runs.map((run) => (
                <div key={run.id} className="space-y-2 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">
                        {run.integrationLabel ?? connectorProviderLabels[run.provider]}
                      </p>
                      <p className="text-[11px] text-foreground-subtle">
                        {syncRunTriggerLabels[run.triggerType]} ·{" "}
                        {formatDateTimeIST(run.startedAt)}
                      </p>
                    </div>
                    <Badge variant={runBadgeVariant(run.status)}>
                      {syncRunStatusLabels[run.status]}
                    </Badge>
                  </div>
                  <p className="text-foreground-muted tabular-nums">
                    Req: {run.requestsMade} · 429s: {run.rateLimitEvents} · Fetched:{" "}
                    {run.jobsFetched} · India: {run.jobsEligibleIndia} · Dup:{" "}
                    {run.duplicatesDetected} · Intake: +{run.intakeRecordsCreated}/
                    {run.intakeRecordsUpdated}
                  </p>
                  {run.errorSummary ? (
                    <p className="rounded border border-danger-border bg-danger-soft px-2.5 py-1.5 text-[11px] text-danger">
                      {run.errorSummary}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/60 uppercase tracking-wider text-foreground-subtle">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Board / Provider</th>
                    <th className="px-4 py-3 font-semibold">Trigger</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">API / 429</th>
                    <th className="px-4 py-3 font-semibold">India / Quar. / Rej.</th>
                    <th className="px-4 py-3 font-semibold">Dup / Intake</th>
                    <th className="px-4 py-3 font-semibold">Started (IST)</th>
                    <th className="px-4 py-3 font-semibold">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {runs.map((run) => (
                    <tr key={run.id} className="hover:bg-surface-muted/35">
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">
                          {run.integrationLabel ?? "Board"}
                        </p>
                        <p className="text-[11px] text-foreground-subtle">
                          {connectorProviderLabels[run.provider]}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-foreground-muted">
                        {syncRunTriggerLabels[run.triggerType]}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={runBadgeVariant(run.status)}>
                          {syncRunStatusLabels[run.status]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-foreground-muted">
                        {run.requestsMade} / {run.rateLimitEvents}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-foreground-muted">
                        {run.jobsEligibleIndia} / {run.jobsQuarantinedAmbiguous} /{" "}
                        {run.jobsRejectedNonIndia}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-foreground-muted">
                        {run.duplicatesDetected} / +{run.intakeRecordsCreated} (
                        {run.intakeRecordsUpdated} upd)
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-foreground-muted">
                        {formatDateTimeIST(run.startedAt)}
                        {run.durationMs !== null ? (
                          <span className="block text-[11px] text-foreground-subtle">
                            {run.durationMs} ms
                          </span>
                        ) : null}
                      </td>
                      <td className="max-w-xs px-4 py-3 text-foreground-muted">
                        {run.errorSummary ? (
                          <span className="text-danger">{run.errorSummary}</span>
                        ) : run.closedDetectedCount > 0 ? (
                          <span>
                            {run.closedDetectedCount} absent item(s) flagged for
                            re-verification
                          </span>
                        ) : run.jobsExcludedUnpublished > 0 ? (
                          <span>
                            Excluded {run.jobsExcludedUnpublished} unlisted/non-public
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
