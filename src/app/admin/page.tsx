import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Clock,
  CopyCheck,
  FileEdit,
  FileSpreadsheet,
  Inbox,
  Link2Off,
  Plus,
} from "lucide-react";
import { requireAdminPageAccess } from "@/lib/admin-auth";
import {
  getAdminDashboardStats,
  listAdminOpportunities,
} from "@/lib/repositories/admin-repository";
import {
  formatDateIST,
  redistributionStatusLabels,
  sourceCategoryLabels,
  statusLabels,
} from "@/lib/formatters";
import { AdminShell } from "@/components/admin/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const { session, supabase } = await requireAdminPageAccess();

  const [stats, recentJobs, upcomingDeadlines] = await Promise.all([
    getAdminDashboardStats(supabase),
    listAdminOpportunities(supabase, { limit: 6 }),
    supabase
      .from("opportunities")
      .select("id, slug, title, application_deadline, status, companies ( name )")
      .in("status", ["published", "closing_soon"])
      .not("application_deadline", "is", null)
      .gte("application_deadline", new Date().toISOString())
      .order("application_deadline", { ascending: true })
      .limit(6),
  ]);

  const curationCards = [
    {
      label: "Added today (IST)",
      value: stats.addedTodayCount ?? 0,
      hint: `${stats.publishedCount} published live`,
      icon: CheckCircle2,
      href: "/admin/jobs",
    },
    {
      label: "Pending intake",
      value: stats.pendingIntakeCount ?? 0,
      hint: `${stats.awaitingReviewCount ?? 0} awaiting review`,
      icon: Inbox,
      href: "/admin/intake",
    },
    {
      label: "Duplicate matches",
      value: stats.duplicateFlaggedCount ?? 0,
      hint: "Requires human decision",
      icon: CopyCheck,
      href: "/admin/intake?status=duplicate_flagged",
    },
    {
      label: "Awaiting publication",
      value: stats.draftCount,
      hint: "Drafts hidden from public",
      icon: FileEdit,
      href: "/admin/jobs?status=draft",
    },
    {
      label: "Verification due today",
      value: stats.verificationDueTodayCount ?? 0,
      hint: `${stats.overdueVerificationCount ?? 0} overdue`,
      icon: Clock,
      href: "/admin/verification?view=due_today",
    },
    {
      label: "Overdue verification",
      value: stats.overdueVerificationCount ?? 0,
      hint: `${stats.needsVerificationCount} flagged`,
      icon: AlertTriangle,
      href: "/admin/verification?view=overdue",
    },
    {
      label: "Deadlines approaching",
      value: stats.deadlinesApproachingCount ?? 0,
      hint: "Within next 7 days",
      icon: CalendarClock,
      href: "/admin/verification?view=upcoming_deadlines",
    },
    {
      label: "Recently closed",
      value: stats.recentlyClosedCount ?? 0,
      hint: `${stats.closedCount} total closed/archived`,
      icon: Briefcase,
      href: "/admin/verification?view=recently_closed",
    },
  ] as const;

  const deadlines = (upcomingDeadlines.data ?? []) as unknown as Array<{
    id: string;
    slug: string;
    title: string;
    application_deadline: string;
    status: string;
    companies: { name: string } | null;
  }>;

  const bySource = stats.bySource ?? [];

  return (
    <AdminShell email={session.email} role={session.role}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
            Daily Curation Dashboard
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Live database queues from Supabase PostgreSQL. Zero estimated or
            fabricated coverage metrics.
          </p>
          {session.currentAal === "aal2" ? (
            <div className="mt-2 inline-flex flex-wrap items-center gap-1.5">
              <Badge variant="accent" className="font-mono text-[10px] uppercase">
                MFA Verified · AAL2
              </Badge>
              {(stats.requiresCorrectionCount ?? 0) > 0 ? (
                <Link href="/admin/verification?view=requires_correction">
                  <Badge variant="warning">
                    {stats.requiresCorrectionCount} needing correction
                  </Badge>
                </Link>
              ) : null}
              {(stats.destinationInaccessibleCount ?? 0) > 0 ? (
                <Link href="/admin/verification?view=inaccessible_destination">
                  <Badge variant="danger">
                    <Link2Off className="mr-1 h-3 w-3" aria-hidden="true" />
                    {stats.destinationInaccessibleCount} inaccessible link
                    {stats.destinationInaccessibleCount === 1 ? "" : "s"}
                  </Badge>
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/imports">
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>CSV import</span>
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/intake">
              <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Intake workspace</span>
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/admin/jobs/new">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New opportunity</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Real Database Summary Metrics */}
      <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {curationCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="group rounded-lg border border-border bg-surface p-4 transition-colors hover:border-border-strong"
            >
              <div className="flex items-center justify-between gap-2 text-foreground-subtle">
                <span className="text-xs font-medium">{card.label}</span>
                <Icon
                  className="h-4 w-4 transition-colors group-hover:text-accent"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2.5 text-2xl font-semibold tabular-nums text-foreground">
                {card.value}
              </p>
              <p className="mt-0.5 text-[11px] text-foreground-subtle">
                {card.hint}
              </p>
            </Link>
          );
        })}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recently updated listings */}
        <section className="overflow-hidden rounded-lg border border-border bg-surface lg:col-span-7">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="text-sm font-semibold text-foreground">
              Recent opportunities
            </h2>
            <Link
              href="/admin/jobs"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              <span>Manage all</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {recentJobs.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-foreground">
                No opportunities in the database yet
              </p>
              <p className="mt-1 text-xs text-foreground-muted">
                Paste a job description in the Intake workspace, import a CSV as
                drafts, or create a listing directly.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link href="/admin/intake">Open Intake Workspace</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/admin/jobs/new">Create opportunity</Link>
                </Button>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {recentJobs.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/admin/jobs/${item.id}/edit`}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface-muted/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-foreground-muted">
                        {item.companyName} · {item.sourceCount} source
                        {item.sourceCount === 1 ? "" : "s"} · Verified{" "}
                        {formatDateIST(item.lastVerifiedAt)}
                      </p>
                    </div>
                    <Badge
                      variant={
                        item.status === "published"
                          ? "accent"
                          : item.status === "closing_soon"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {statusLabels[item.status]}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Upcoming deadlines */}
        <section className="overflow-hidden rounded-lg border border-border bg-surface lg:col-span-5">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <CalendarClock className="h-4 w-4 text-foreground-subtle" aria-hidden="true" />
              <span>Upcoming deadlines</span>
            </h2>
            <Link
              href="/admin/verification?view=upcoming_deadlines"
              className="text-xs font-medium text-accent hover:underline"
            >
              Verification queue
            </Link>
          </div>

          {deadlines.length === 0 ? (
            <div className="p-8 text-center text-xs text-foreground-subtle">
              No published listings have upcoming application deadlines.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {deadlines.map((row) => (
                <li key={row.id}>
                  <Link
                    href={`/admin/jobs/${row.id}/edit`}
                    className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-surface-muted/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {row.title}
                      </p>
                      <p className="truncate text-xs text-foreground-muted">
                        {row.companies?.name ?? "Company"}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-medium tabular-nums text-warning">
                      {formatDateIST(row.application_deadline)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Listings Discovered by Source (honest distinction from external totals) */}
      <section className="mt-6 overflow-hidden rounded-lg border border-border bg-surface">
        <div className="flex flex-col gap-1 border-b border-border px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Records discovered by source
            </h2>
            <p className="text-[11px] text-foreground-subtle">
              Shows ONLY canonical opportunities referenced inside KaaryaMatch —
              not total job counts available on those external platforms.
            </p>
          </div>
          <Link
            href="/admin/sources"
            className="shrink-0 text-xs font-medium text-accent hover:underline"
          >
            Manage permissions
          </Link>
        </div>

        {bySource.length === 0 ? (
          <div className="p-6 text-center text-xs text-foreground-subtle">
            No discovery sources registered yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
            {bySource.map((src) => (
              <div
                key={src.sourceId}
                className="flex items-center justify-between gap-3 border-b border-border px-5 py-3 sm:border-r"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-foreground">
                    {src.sourceName}
                  </p>
                  <p className="truncate text-[11px] text-foreground-subtle">
                    {sourceCategoryLabels[src.sourceCategory]} ·{" "}
                    {redistributionStatusLabels[src.redistributionStatus]}
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-surface-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-foreground">
                  {src.discoveredCount}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </AdminShell>
  );
}
