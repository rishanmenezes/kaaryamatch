"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Mail,
  Send,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { formatDateTimeIST } from "@/lib/formatters";
import {
  addManualEmailSuppressionAction,
  sendAdminTestEmailAction,
} from "@/app/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";

export interface NotificationsAdminStats {
  active: number;
  pendingVerification: number;
  paused: number;
  unsubscribed: number;
  bounced: number;
  sentEvents: number;
  failedEvents: number;
  queuedEvents: number;
  testModeEvents: number;
  suppressedCount: number;
}

export interface NotificationsAdminData {
  stats: NotificationsAdminStats;
  serviceStatus: {
    serviceRoleReady: boolean;
    emailProviderReady: boolean;
    emailProviderName: string;
    cronSecretReady: boolean;
  };
  adminEmailMasked: string;
  digests: Array<{
    id: string;
    digestType: string;
    periodKey: string;
    status: string;
    recipientCount: number;
    sentCount: number;
    failedCount: number;
    skippedCount: number;
    startedAt: string;
    finishedAt: string | null;
  }>;
  recentEvents: Array<{
    id: string;
    notificationType: string;
    status: string;
    provider: string;
    attemptCount: number;
    lastError: string | null;
    createdAt: string;
    sentAt: string | null;
  }>;
  suppressed: Array<{
    id: string;
    emailMasked: string;
    reason: string;
    notes: string | null;
    createdAt: string;
  }>;
}

export function NotificationsAdminPanel({
  data,
}: {
  data: NotificationsAdminData;
}) {
  const { stats, serviceStatus } = data;
  const [confirmSelfSend, setConfirmSelfSend] = React.useState(false);
  const [sendingTest, setSendingTest] = React.useState(false);
  const [testNotice, setTestNotice] = React.useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  const [suppressEmail, setSuppressEmail] = React.useState("");
  const [suppressNotes, setSuppressNotes] = React.useState("");
  const [suppressing, setSuppressing] = React.useState(false);
  const [suppressNotice, setSuppressNotice] = React.useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  async function handleTestEmail() {
    setSendingTest(true);
    setTestNotice(null);
    const res = await sendAdminTestEmailAction({ confirmSelfSend });
    setSendingTest(false);
    if (!res.ok) {
      setTestNotice({ kind: "error", text: res.error || "Test email failed." });
      return;
    }
    setTestNotice({
      kind: "ok",
      text: res.data?.message || "Diagnostic check completed.",
    });
  }

  async function handleSuppress(e: React.FormEvent) {
    e.preventDefault();
    setSuppressing(true);
    setSuppressNotice(null);
    const res = await addManualEmailSuppressionAction({
      email: suppressEmail,
      notes: suppressNotes,
    });
    setSuppressing(false);
    if (!res.ok) {
      setSuppressNotice({ kind: "error", text: res.error || "Could not suppress email." });
      return;
    }
    setSuppressEmail("");
    setSuppressNotes("");
    setSuppressNotice({
      kind: "ok",
      text: "Address added to suppression list and any active subscription unsubscribed.",
    });
  }

  const statCards = [
    { label: "Active subscribers", value: stats.active, note: "Double opt-in verified" },
    { label: "Pending verification", value: stats.pendingVerification, note: "Never emailed alerts" },
    { label: "Paused", value: stats.paused, note: "Temporarily halted" },
    { label: "Unsubscribed / Bounced", value: stats.unsubscribed + stats.bounced, note: `${stats.unsubscribed} unsub · ${stats.bounced} bounced` },
    { label: "Sent deliveries", value: stats.sentEvents, note: `${stats.testModeEvents} test-mode` },
    { label: "Failed / Queued", value: stats.failedEvents + stats.queuedEvents, note: `${stats.failedEvents} failed · ${stats.queuedEvents} queued` },
    { label: "Suppressed addresses", value: stats.suppressedCount, note: "Do-not-email list" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge variant="outline" className="mb-2 gap-1">
            <ShieldCheck className="h-3 w-3 text-accent" aria-hidden="true" />
            <span>MFA Verified · AAL2</span>
          </Badge>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
            Notifications &amp; Email Alerts
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Live database metrics only. Verification tokens and secret hashes are
            isolated from administrator queries.
          </p>
        </div>
      </div>

      {/* Readiness Indicators */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs font-medium text-foreground-subtle">Email Provider</p>
          <div className="mt-1.5 flex items-center gap-2">
            {serviceStatus.emailProviderReady ? (
              <CheckCircle2 className="h-4 w-4 text-accent" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
            )}
            <span className="text-sm font-semibold text-foreground">
              {serviceStatus.emailProviderReady
                ? "Resend configured"
                : "Unconfigured (test mode)"}
            </span>
          </div>
          <p className="mt-1 text-xs text-foreground-muted">
            Requires `RESEND_API_KEY` + verified domain `EMAIL_FROM`.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs font-medium text-foreground-subtle">
            Public Opt-In Persistence
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            {serviceStatus.serviceRoleReady ? (
              <CheckCircle2 className="h-4 w-4 text-accent" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
            )}
            <span className="text-sm font-semibold text-foreground">
              {serviceStatus.serviceRoleReady ? "Service key present" : "Service key missing"}
            </span>
          </div>
          <p className="mt-1 text-xs text-foreground-muted">
            Anonymous users never touch subscriber tables directly.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs font-medium text-foreground-subtle">Scheduled Delivery</p>
          <div className="mt-1.5 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-warning" aria-hidden="true" />
            <span className="text-sm font-semibold text-foreground">
              {serviceStatus.cronSecretReady
                ? "Endpoint armed (external cron needed)"
                : "Not active (secret unset)"}
            </span>
          </div>
          <p className="mt-1 text-xs text-foreground-muted">
            Continuous polling is disabled. Configure an external cron calling{" "}
            <code className="font-mono text-[11px]">/api/notifications/process</code>.
          </p>
        </div>
      </section>

      {/* Live DB Counters */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {statCards.map((card) => (
          <div key={card.label} className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs font-medium text-foreground-muted">{card.label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
              {card.value}
            </p>
            <p className="mt-1 text-[11px] text-foreground-subtle">{card.note}</p>
          </div>
        ))}
      </section>

      {/* Restricted Admin-Only Self Test Email + Manual Suppression */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Send className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Admin Diagnostic Test Email</span>
          </h2>
          <p className="mt-1 text-xs text-foreground-muted">
            Restricted strictly to your signed-in admin address ({data.adminEmailMasked}).
            No bulk campaign sending is exposed in this panel.
          </p>
          <label className="mt-3 flex items-start gap-2 text-xs text-foreground cursor-pointer">
            <Checkbox
              checked={confirmSelfSend}
              onCheckedChange={(v) => setConfirmSelfSend(v === true)}
              className="mt-0.5"
            />
            <span>Confirm sending one diagnostic test email only to myself.</span>
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!confirmSelfSend || sendingTest}
              onClick={() => void handleTestEmail()}
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{sendingTest ? "Running check…" : "Send test email to me"}</span>
            </Button>
          </div>
          {testNotice ? (
            <p
              role="status"
              className={`mt-3 rounded-md border px-3 py-2 text-xs ${
                testNotice.kind === "error"
                  ? "border-danger/40 bg-danger-soft/50 text-danger"
                  : "border-accent-border bg-accent-soft/50 text-foreground"
              }`}
            >
              {testNotice.text}
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-foreground">Manual Suppression</h2>
          <p className="mt-1 text-xs text-foreground-muted">
            Add an email address to the do-not-email suppression list (e.g., bounce or
            deletion request).
          </p>
          <form onSubmit={handleSuppress} className="mt-3 space-y-2.5">
            <Input
              type="email"
              required
              placeholder="address@example.com"
              value={suppressEmail}
              onChange={(e) => setSuppressEmail(e.target.value)}
              aria-label="Email address to suppress"
            />
            <Input
              placeholder="Reason / note (optional)"
              value={suppressNotes}
              onChange={(e) => setSuppressNotes(e.target.value)}
              maxLength={300}
            />
            <Button type="submit" variant="outline" size="sm" disabled={suppressing}>
              {suppressing ? "Saving…" : "Add to suppression list"}
            </Button>
          </form>
          {suppressNotice ? (
            <p
              role="status"
              className={`mt-3 rounded-md border px-3 py-2 text-xs ${
                suppressNotice.kind === "error"
                  ? "border-danger/40 bg-danger-soft/50 text-danger"
                  : "border-accent-border bg-accent-soft/50 text-foreground"
              }`}
            >
              {suppressNotice.text}
            </p>
          ) : null}
        </div>
      </section>

      {/* Digest Execution History */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Digest Execution History</h2>
        {data.digests.length === 0 ? (
          <p className="mt-2 text-xs text-foreground-muted">
            No digest runs recorded yet. Scheduled digests remain inactive until a cron
            trigger is configured.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-border text-foreground-subtle">
                <tr>
                  <th className="py-2 pr-3 font-medium">Period</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Sent</th>
                  <th className="py-2 pr-3 font-medium">Failed</th>
                  <th className="py-2 pr-3 font-medium">Skipped</th>
                  <th className="py-2 font-medium">Started (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.digests.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2 pr-3 font-mono">{d.periodKey}</td>
                    <td className="py-2 pr-3 capitalize">{d.digestType}</td>
                    <td className="py-2 pr-3">
                      <Badge variant="outline">{d.status}</Badge>
                    </td>
                    <td className="py-2 pr-3 tabular-nums">{d.sentCount}</td>
                    <td className="py-2 pr-3 tabular-nums">{d.failedCount}</td>
                    <td className="py-2 pr-3 tabular-nums">{d.skippedCount}</td>
                    <td className="py-2 text-foreground-muted">
                      {formatDateTimeIST(d.startedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Delivery Event Log */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Recent Delivery Events (Append-Only Audit)
        </h2>
        {data.recentEvents.length === 0 ? (
          <p className="mt-2 text-xs text-foreground-muted">
            No notification delivery events recorded yet.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-border text-foreground-subtle">
                <tr>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Provider</th>
                  <th className="py-2 pr-3 font-medium">Attempts</th>
                  <th className="py-2 pr-3 font-medium">Error</th>
                  <th className="py-2 font-medium">Created (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.recentEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2 pr-3">{ev.notificationType.replaceAll("_", " ")}</td>
                    <td className="py-2 pr-3">
                      <Badge
                        variant={
                          ev.status === "sent"
                            ? "accent"
                            : ev.status === "failed"
                              ? "danger"
                              : "outline"
                        }
                      >
                        {ev.status}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3 font-mono">{ev.provider}</td>
                    <td className="py-2 pr-3 tabular-nums">{ev.attemptCount}</td>
                    <td className="max-w-[200px] truncate py-2 pr-3 text-foreground-muted">
                      {ev.lastError || "—"}
                    </td>
                    <td className="py-2 text-foreground-muted">
                      {formatDateTimeIST(ev.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Suppressed List Summary */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Suppressed Email Addresses (Masked)
        </h2>
        {data.suppressed.length === 0 ? (
          <p className="mt-2 text-xs text-foreground-muted">
            No suppressed email addresses on record.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-xs">
            {data.suppressed.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-mono font-medium text-foreground">
                    {item.emailMasked}
                  </span>
                  {item.notes ? (
                    <span className="ml-2 text-foreground-subtle">— {item.notes}</span>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{item.reason}</Badge>
                  <span className="text-foreground-subtle">
                    {formatDateTimeIST(item.createdAt)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
