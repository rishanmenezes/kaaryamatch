"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Bell, CheckCircle2, Info, ShieldCheck } from "lucide-react";
import {
  EMPLOYMENT_TYPES,
  EXPERIENCE_FILTER_OPTIONS,
  WORK_MODES,
  experienceFilterLabels,
} from "@/lib/filters";
import { employmentTypeLabels, workModeLabels } from "@/lib/formatters";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import type { EmploymentType, WorkMode } from "@/types/domain";
import type { AlertFrequency } from "@/lib/notifications/schemas";

interface AlertsSubscribeClientProps {
  locations: Array<{ slug: string; city: string; state: string }>;
  categories: Array<{ slug: string; name: string }>;
  serviceRoleReady: boolean;
  emailProviderReady: boolean;
}

export function AlertsSubscribeClient({
  locations,
  categories,
  serviceRoleReady,
  emailProviderReady,
}: AlertsSubscribeClientProps) {
  const { followedCompanies } = useCandidateWorkspace();
  const [email, setEmail] = React.useState("");
  const [keywords, setKeywords] = React.useState("");
  const [companyNames, setCompanyNames] = React.useState("");
  const [skills, setSkills] = React.useState("");
  const [selectedLocations, setSelectedLocations] = React.useState<string[]>([]);
  const [experience, setExperience] = React.useState("");
  const [selectedTypes, setSelectedTypes] = React.useState<EmploymentType[]>([]);
  const [selectedWorkModes, setSelectedWorkModes] = React.useState<WorkMode[]>([]);
  const [selectedCategories, setSelectedCategories] = React.useState<string[]>([]);
  const [frequency, setFrequency] = React.useState<AlertFrequency>("daily");
  const [notifyImmediate, setNotifyImmediate] = React.useState(false);
  const [notifyDaily, setNotifyDaily] = React.useState(true);
  const [notifyWeekly, setNotifyWeekly] = React.useState(false);
  const [notifyDeadlines, setNotifyDeadlines] = React.useState(true);
  const [notifyCompanyAlerts, setNotifyCompanyAlerts] = React.useState(false);
  const [includeFollowed, setIncludeFollowed] = React.useState(false);
  const [consentAccepted, setConsentAccepted] = React.useState(false);

  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<{
    message: string;
    deliveryMode: "live" | "test_mode" | "suppressed";
  } | null>(null);

  const [resendEmail, setResendEmail] = React.useState("");
  const [resendStatus, setResendStatus] = React.useState<string | null>(null);
  const [resending, setResending] = React.useState(false);

  function toggleArrayValue<T extends string>(
    list: T[],
    setList: (next: T[]) => void,
    value: T
  ) {
    setList(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!consentAccepted) {
      setError(
        "Please explicitly tick the consent checkbox to opt in to optional email alerts."
      );
      return;
    }

    setSubmitting(true);
    try {
      const followedIds =
        includeFollowed && notifyCompanyAlerts
          ? followedCompanies
              .map((c) => c.id)
              .filter((id) => /^[0-9a-f-]{36}$/i.test(id))
          : [];

      const res = await fetch("/api/alerts/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          frequency,
          notifyImmediate,
          notifyDaily,
          notifyWeekly,
          notifyDeadlines,
          notifyCompanyAlerts,
          followedCompanyIds: followedIds,
          consentAccepted: true,
          criteria: {
            keywords: keywords.trim(),
            companyNames: companyNames
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            companyIds: [],
            locationSlugs: selectedLocations,
            states: [],
            experience,
            employmentTypes: selectedTypes,
            workModes: selectedWorkModes,
            skills: skills
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            categories: selectedCategories,
          },
        }),
      });
      const json = (await res.json()) as {
        message?: string;
        deliveryMode?: "live" | "test_mode" | "suppressed";
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Could not create alert request.");
        return;
      }
      setResult({
        message:
          json.message ||
          "If eligible, a double-opt-in verification request has been prepared.",
        deliveryMode: json.deliveryMode ?? "test_mode",
      });
    } catch {
      setError("Network error while submitting alert request.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend(e: React.FormEvent) {
    e.preventDefault();
    setResendStatus(null);
    setResending(true);
    try {
      const res = await fetch("/api/alerts/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resendEmail.trim() }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      setResendStatus(
        res.ok
          ? json.message || "If pending verification, a new link was prepared."
          : json.error || "Please wait before trying again."
      );
    } catch {
      setResendStatus("Network error while requesting verification resend.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="border-b border-border pb-6">
        <Badge variant="outline" className="mb-2">
          Optional · Double opt-in · Zero candidate account
        </Badge>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
          Email Job Alerts
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-foreground-muted">
          Browsing, searching, and saving roles are completely free without an email.
          Subscribe only if you want verified updates for newly published Indian
          opportunities matching your selected public filters.
        </p>
      </div>

      {/* Honest runtime status banner */}
      {!serviceRoleReady || !emailProviderReady ? (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-warning/40 bg-warning-soft/50 p-4 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">Live email delivery is not active yet</p>
            <p className="text-xs leading-relaxed text-foreground-muted">
              {!serviceRoleReady
                ? "Server-side alert persistence (SUPABASE_SERVICE_ROLE_KEY) is not configured in this environment, so submissions will return 503 safely without storing anything. "
                : ""}
              {!emailProviderReady
                ? "No external email provider (RESEND_API_KEY / EMAIL_FROM) is configured, so no real emails are sent yet. "
                : ""}
              You can always use your browser-local{" "}
              <Link href="/saved" className="font-medium text-accent hover:underline">
                Saved Hub
              </Link>{" "}
              without providing an email.
            </p>
          </div>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="mt-6 space-y-6 rounded-xl border border-border bg-surface p-5 sm:p-7"
      >
        {/* Email & Frequency */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="alert-email" className="mb-1.5 block text-xs font-medium">
              Email address *
            </label>
            <Input
              id="alert-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              maxLength={254}
            />
          </div>
          <div>
            <label htmlFor="alert-frequency" className="mb-1.5 block text-xs font-medium">
              Primary digest frequency
            </label>
            <select
              id="alert-frequency"
              value={frequency}
              onChange={(e) => {
                const next = e.target.value as AlertFrequency;
                setFrequency(next);
                setNotifyImmediate(next === "immediate");
                setNotifyDaily(next === "daily");
                setNotifyWeekly(next === "weekly");
              }}
              className="h-10 w-full rounded-md border border-border-strong bg-background px-3 text-sm text-foreground focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
            >
              <option value="daily">Daily digest (IST)</option>
              <option value="weekly">Weekly digest (IST)</option>
              <option value="immediate">Immediate new-job alerts</option>
            </select>
          </div>
        </div>

        {/* Criteria */}
        <div className="space-y-4 border-t border-border pt-5">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Alert filters</h2>
            <p className="text-xs text-foreground-muted">
              Only public job filters are stored. College name, CGPA/percentage,
              backlogs, and resumes are never sent or saved with email alerts.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="alert-keywords" className="mb-1.5 block text-xs font-medium">
                Keywords / role titles
              </label>
              <Input
                id="alert-keywords"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="e.g. Software Engineer, Data Analyst"
                maxLength={160}
              />
            </div>
            <div>
              <label htmlFor="alert-companies" className="mb-1.5 block text-xs font-medium">
                Companies (comma-separated)
              </label>
              <Input
                id="alert-companies"
                value={companyNames}
                onChange={(e) => setCompanyNames(e.target.value)}
                placeholder="e.g. Razorpay, Infosys"
              />
            </div>
            <div>
              <label htmlFor="alert-skills" className="mb-1.5 block text-xs font-medium">
                Skills (comma-separated)
              </label>
              <Input
                id="alert-skills"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="e.g. Python, SQL, React"
              />
            </div>
            <div>
              <label htmlFor="alert-experience" className="mb-1.5 block text-xs font-medium">
                Experience level
              </label>
              <select
                id="alert-experience"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                className="h-10 w-full rounded-md border border-border-strong bg-background px-3 text-sm text-foreground focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
              >
                <option value="">Any experience</option>
                {EXPERIENCE_FILTER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {experienceFilterLabels[opt]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-foreground">Preferred cities</p>
            <div className="flex flex-wrap gap-1.5">
              {locations.slice(0, 14).map((loc) => {
                const active = selectedLocations.includes(loc.slug);
                return (
                  <button
                    key={loc.slug}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      toggleArrayValue(selectedLocations, setSelectedLocations, loc.slug)
                    }
                    className={`rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                      active
                        ? "border-accent-border bg-accent-soft text-accent"
                        : "border-border bg-surface-muted/40 text-foreground-muted hover:text-foreground"
                    }`}
                  >
                    {loc.city}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-foreground">Opportunity types</p>
            <div className="flex flex-wrap gap-1.5">
              {EMPLOYMENT_TYPES.map((t) => {
                const active = selectedTypes.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleArrayValue(selectedTypes, setSelectedTypes, t)}
                    className={`rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                      active
                        ? "border-accent-border bg-accent-soft text-accent"
                        : "border-border bg-surface-muted/40 text-foreground-muted hover:text-foreground"
                    }`}
                  >
                    {employmentTypeLabels[t]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium text-foreground">Work mode</p>
              <div className="flex flex-wrap gap-1.5">
                {WORK_MODES.map((m) => {
                  const active = selectedWorkModes.includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        toggleArrayValue(selectedWorkModes, setSelectedWorkModes, m)
                      }
                      className={`rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                        active
                          ? "border-accent-border bg-accent-soft text-accent"
                          : "border-border bg-surface-muted/40 text-foreground-muted hover:text-foreground"
                      }`}
                    >
                      {workModeLabels[m]}
                    </button>
                  );
                })}
              </div>
            </div>

            {categories.length > 0 ? (
              <div>
                <p className="mb-2 text-xs font-medium text-foreground">Categories</p>
                <div className="flex flex-wrap gap-1.5">
                  {categories.slice(0, 8).map((cat) => {
                    const active = selectedCategories.includes(cat.slug);
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          toggleArrayValue(
                            selectedCategories,
                            setSelectedCategories,
                            cat.slug
                          )
                        }
                        className={`rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                          active
                            ? "border-accent-border bg-accent-soft text-accent"
                            : "border-border bg-surface-muted/40 text-foreground-muted hover:text-foreground"
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Notification type opt-ins */}
        <div className="space-y-3 border-t border-border pt-5">
          <h2 className="text-sm font-semibold text-foreground">Notification preferences</h2>
          <label className="flex items-start gap-2.5 text-xs text-foreground-muted cursor-pointer">
            <Checkbox
              checked={notifyDeadlines}
              onCheckedChange={(v) => setNotifyDeadlines(v === true)}
              className="mt-0.5"
            />
            <span>
              <strong className="text-foreground">Deadline reminders:</strong> remind me
              when matching jobs have deadlines within 3 days.
            </span>
          </label>
          <label className="flex items-start gap-2.5 text-xs text-foreground-muted cursor-pointer">
            <Checkbox
              checked={notifyCompanyAlerts}
              onCheckedChange={(v) => setNotifyCompanyAlerts(v === true)}
              className="mt-0.5"
            />
            <span>
              <strong className="text-foreground">Followed company alerts:</strong> notify
              me when a company I opted to track publishes a new role.
            </span>
          </label>
          {notifyCompanyAlerts && followedCompanies.length > 0 ? (
            <label className="ml-6 flex items-start gap-2.5 text-xs text-foreground-muted cursor-pointer">
              <Checkbox
                checked={includeFollowed}
                onCheckedChange={(v) => setIncludeFollowed(v === true)}
                className="mt-0.5"
              />
              <span>
                Include my {followedCompanies.length} locally followed compan
                {followedCompanies.length === 1 ? "y" : "ies"} in this alert subscription.
              </span>
            </label>
          ) : null}
        </div>

        {/* Explicit DPDP-aligned unbundled consent */}
        <div className="space-y-3 rounded-lg border border-border bg-surface-muted/50 p-4">
          <div className="flex items-start gap-2 text-xs text-foreground-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <p className="leading-relaxed">
              We collect only your email address and the public alert filters selected
              above solely to send optional job alerts after double opt-in verification.
              No candidate account is created. Every email includes an instant one-click
              unsubscribe link requiring no login. Read our{" "}
              <Link href="/privacy" className="font-medium text-accent hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
          </div>

          <label className="flex items-start gap-2.5 text-xs font-medium text-foreground cursor-pointer">
            <Checkbox
              id="alert-consent"
              checked={consentAccepted}
              onCheckedChange={(v) => setConsentAccepted(v === true)}
              className="mt-0.5"
            />
            <span>
              I explicitly consent to receive optional email job alerts matching the
              filters above and understand I can withdraw consent or unsubscribe at any
              time.
            </span>
          </label>
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-md border border-danger/40 bg-danger-soft/60 px-3.5 py-2.5 text-xs text-danger"
          >
            {error}
          </div>
        ) : null}

        {result ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-accent-border bg-accent-soft/60 px-3.5 py-3 text-xs text-foreground"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {result.deliveryMode === "test_mode"
                  ? "Recorded in test mode (no email sent)"
                  : "Verification request accepted"}
              </p>
              <p className="mt-0.5 text-foreground-muted">{result.message}</p>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-foreground-subtle">
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
            Double opt-in required before any alert is sent.
          </span>
          <Button type="submit" disabled={submitting}>
            <Bell className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? "Submitting…" : "Request email alerts"}</span>
          </Button>
        </div>
      </form>

      {/* Resend verification form */}
      <section className="mt-6 rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Need a new verification link?
        </h2>
        <p className="mt-1 text-xs text-foreground-muted">
          Rate-limited resend for pending subscriptions. Responses are identical whether
          or not an address exists to prevent account/subscriber enumeration.
        </p>
        <form onSubmit={handleResend} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input
            type="email"
            required
            value={resendEmail}
            onChange={(e) => setResendEmail(e.target.value)}
            placeholder="you@example.com"
            className="sm:max-w-sm"
            aria-label="Email address for verification resend"
          />
          <Button type="submit" variant="outline" size="sm" disabled={resending}>
            {resending ? "Checking…" : "Resend verification"}
          </Button>
        </form>
        {resendStatus ? (
          <p className="mt-2 text-xs text-foreground-muted" role="status">
            {resendStatus}
          </p>
        ) : null}
      </section>
    </div>
  );
}
