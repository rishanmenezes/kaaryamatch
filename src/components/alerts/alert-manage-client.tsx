"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Pause, Play, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import type { AlertCriteria, AlertFrequency, AlertSubscriptionStatus } from "@/lib/notifications/schemas";

interface ManageView {
  maskedEmail: string;
  status: AlertSubscriptionStatus;
  frequency: AlertFrequency;
  criteria: AlertCriteria;
  notifyImmediate: boolean;
  notifyDaily: boolean;
  notifyWeekly: boolean;
  notifyDeadlines: boolean;
  notifyCompanyAlerts: boolean;
  consentVersion: string;
  verifiedAt: string | null;
}

export function AlertManageClient({ token }: { token: string }) {
  const [loading, setLoading] = React.useState(Boolean(token));
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(
    token ? null : "Missing preference management token. Use the link from any alert email."
  );
  const [notice, setNotice] = React.useState<string | null>(null);
  const [view, setView] = React.useState<ManageView | null>(null);

  const [keywords, setKeywords] = React.useState("");
  const [locations, setLocations] = React.useState("");
  const [categories, setCategories] = React.useState("");
  const [frequency, setFrequency] = React.useState<AlertFrequency>("daily");
  const [notifyDeadlines, setNotifyDeadlines] = React.useState(true);
  const [notifyCompanyAlerts, setNotifyCompanyAlerts] = React.useState(false);

  const applyView = React.useCallback((data: ManageView) => {
    setView(data);
    setKeywords(data.criteria?.keywords ?? "");
    setLocations((data.criteria?.locationSlugs ?? []).join(", "));
    setCategories((data.criteria?.categories ?? []).join(", "));
    setFrequency(data.frequency);
    setNotifyDeadlines(data.notifyDeadlines);
    setNotifyCompanyAlerts(data.notifyCompanyAlerts);
  }, []);

  React.useEffect(() => {
    if (!token) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/alerts/manage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const json = (await res.json()) as ManageView & { error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(json.error || "Invalid or expired link.");
          return;
        }
        applyView(json);
      } catch {
        if (active) setError("Could not load alert preferences.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token, applyView]);

  async function patchSubscription(action: "update" | "pause" | "resume" | "unsubscribe") {
    if (!view) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/alerts/manage", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          action,
          frequency,
          notifyImmediate: frequency === "immediate",
          notifyDaily: frequency === "daily",
          notifyWeekly: frequency === "weekly",
          notifyDeadlines,
          notifyCompanyAlerts,
          criteria: {
            ...view.criteria,
            keywords: keywords.trim(),
            locationSlugs: locations
              .split(",")
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean),
            categories: categories
              .split(",")
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean),
          },
        }),
      });
      const json = (await res.json()) as ManageView & { error?: string };
      if (!res.ok) {
        setError(json.error || "Failed to save preference changes.");
        return;
      }
      applyView(json);
      setNotice(
        action === "unsubscribe"
          ? "Unsubscribed immediately. Your email has been suppressed from future alerts."
          : action === "pause"
            ? "Alerts paused. Resume anytime using this link."
            : action === "resume"
              ? "Alerts resumed."
              : "Alert preferences updated."
      );
    } catch {
      setError("Network error while updating preferences.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
        Manage Email Alert Preferences
      </h1>
      <p className="mt-1 text-sm text-foreground-muted">
        Token-protected controls — no candidate account or login required.
      </p>

      {loading ? (
        <div className="mt-6 rounded-xl border border-border bg-surface p-6 text-sm text-foreground-muted">
          Loading subscription preferences…
        </div>
      ) : error && !view ? (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-danger/40 bg-danger-soft/50 p-5 text-sm text-danger">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">{error}</p>
            <Button asChild size="sm" variant="outline" className="mt-3">
              <Link href="/alerts">Go to email alerts</Link>
            </Button>
          </div>
        </div>
      ) : view ? (
        <div className="mt-6 space-y-5 rounded-xl border border-border bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
            <div>
              <p className="text-xs text-foreground-subtle">Subscriber</p>
              <p className="font-mono text-sm font-medium text-foreground">
                {view.maskedEmail}
              </p>
            </div>
            <Badge
              variant={
                view.status === "active"
                  ? "accent"
                  : view.status === "paused"
                    ? "warning"
                    : "neutral"
              }
            >
              {view.status.replaceAll("_", " ")}
            </Badge>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="mng-freq" className="mb-1.5 block text-xs font-medium">
                Digest frequency
              </label>
              <select
                id="mng-freq"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as AlertFrequency)}
                className="h-10 w-full rounded-md border border-border-strong bg-background px-3 text-sm"
              >
                <option value="daily">Daily digest (IST)</option>
                <option value="weekly">Weekly digest (IST)</option>
                <option value="immediate">Immediate alerts</option>
              </select>
            </div>

            <div>
              <label htmlFor="mng-kw" className="mb-1.5 block text-xs font-medium">
                Keywords
              </label>
              <Input
                id="mng-kw"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="e.g. Backend, Internship"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="mng-loc" className="mb-1.5 block text-xs font-medium">
                  Location slugs (comma-separated)
                </label>
                <Input
                  id="mng-loc"
                  value={locations}
                  onChange={(e) => setLocations(e.target.value)}
                  placeholder="bengaluru, pune, remote-india"
                />
              </div>
              <div>
                <label htmlFor="mng-cat" className="mb-1.5 block text-xs font-medium">
                  Category slugs (comma-separated)
                </label>
                <Input
                  id="mng-cat"
                  value={categories}
                  onChange={(e) => setCategories(e.target.value)}
                  placeholder="software-engineering, finance"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <Checkbox
                checked={notifyDeadlines}
                onCheckedChange={(v) => setNotifyDeadlines(v === true)}
              />
              <span>Receive approaching deadline reminders</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <Checkbox
                checked={notifyCompanyAlerts}
                onCheckedChange={(v) => setNotifyCompanyAlerts(v === true)}
              />
              <span>Receive alerts for opted-in followed companies</span>
            </label>
          </div>

          {error ? (
            <p className="rounded-md border border-danger/40 bg-danger-soft/50 px-3 py-2 text-xs text-danger">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p className="flex items-center gap-2 rounded-md border border-accent-border bg-accent-soft/50 px-3 py-2 text-xs text-foreground">
              <CheckCircle2 className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>{notice}</span>
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <div className="flex flex-wrap gap-2">
              {view.status === "paused" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => void patchSubscription("resume")}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Resume</span>
                </Button>
              ) : view.status === "active" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => void patchSubscription("pause")}
                >
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pause alerts</span>
                </Button>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={() => void patchSubscription("unsubscribe")}
                className="text-danger hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Unsubscribe immediately</span>
              </Button>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={() => void patchSubscription("update")}
            >
              {saving ? "Saving…" : "Save preferences"}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
