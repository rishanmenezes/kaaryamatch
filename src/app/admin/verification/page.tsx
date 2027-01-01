import Link from "next/link";
import { CheckCircle2, Info } from "lucide-react";
import { requireAdminPageAccess } from "@/lib/admin-auth";
import { listAdminOpportunities } from "@/lib/repositories/admin-repository";
import {
  classifyOpportunityVerification,
  filterByVerificationBucket,
  type VerificationBucket,
} from "@/lib/intelligence/verification";
import { formatDateIST, statusLabels } from "@/lib/formatters";
import { AdminShell } from "@/components/admin/admin-shell";
import { VerificationActions } from "@/components/admin/verification-actions";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

const BUCKETS: Array<{ id: VerificationBucket; label: string }> = [
  { id: "all_attention", label: "Needs attention" },
  { id: "due_today", label: "Due today" },
  { id: "overdue", label: "Overdue" },
  { id: "upcoming_deadlines", label: "Upcoming deadlines" },
  { id: "recently_closed", label: "Recently closed" },
  { id: "requires_correction", label: "Requires correction" },
  { id: "inaccessible_destination", label: "Inaccessible link" },
  { id: "all_active", label: "All active" },
];

export default async function AdminVerificationPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  const activeBucket: VerificationBucket = BUCKETS.some((b) => b.id === view)
    ? (view as VerificationBucket)
    : "all_attention";

  const { session, supabase } = await requireAdminPageAccess();
  const allItems = await listAdminOpportunities(supabase, { limit: 300 });
  const filtered = filterByVerificationBucket(allItems, activeBucket);

  const counts = new Map<VerificationBucket, number>();
  for (const b of BUCKETS) {
    counts.set(b.id, filterByVerificationBucket(allItems, b.id).length);
  }

  return (
    <AdminShell email={session.email} role={session.role}>
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
          Verification & Freshness Queue
        </h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Track original posting dates, discovery dates, configurable check
          intervals, next verification due dates, deadlines, corrections, and
          application link health.
        </p>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-border bg-surface p-3.5 text-xs text-foreground-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        <p>
          A missing response, old posting date, or passed deadline is{" "}
          <strong className="text-foreground">never</strong> treated as
          automatic proof that a vacancy closed. Uncertain listings are flagged
          for re-verification; closure always requires explicit administrator
          confirmation with an audit reason.
        </p>
      </div>

      {/* Filter Tabs */}
      <nav
        aria-label="Verification views"
        className="mt-5 flex flex-wrap gap-1.5 border-b border-border pb-3"
      >
        {BUCKETS.map((bucket) => {
          const isActive = bucket.id === activeBucket;
          const count = counts.get(bucket.id) ?? 0;
          return (
            <Link
              key={bucket.id}
              href={`/admin/verification?view=${bucket.id}`}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? "border-accent-border bg-accent-soft text-accent"
                  : "border-border bg-surface text-foreground-muted hover:bg-muted hover:text-foreground"
              }`}
            >
              <span>{bucket.label}</span>
              <span className="tabular-nums opacity-75">{count}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-5 space-y-3">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border-strong bg-surface p-12 text-center">
            <CheckCircle2 className="h-8 w-8 text-accent" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold text-foreground">
              Nothing in this verification view
            </h2>
            <p className="mt-1 max-w-md text-xs text-foreground-muted">
              No opportunities currently match{" "}
              <span className="font-medium text-foreground">
                {BUCKETS.find((b) => b.id === activeBucket)?.label}
              </span>
              .
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const c = classifyOpportunityVerification(item);
            return (
              <article
                key={item.id}
                className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 xl:flex-row xl:items-center xl:justify-between"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/admin/jobs/${item.id}/edit`}
                      className="text-sm font-semibold text-foreground hover:text-accent hover:underline"
                    >
                      {item.title}
                    </Link>
                    <Badge variant="outline">{statusLabels[item.status]}</Badge>
                    {c.isOverdue ? (
                      <Badge variant="danger">Overdue</Badge>
                    ) : c.isDueToday ? (
                      <Badge variant="warning">Due today</Badge>
                    ) : null}
                    {c.requiresCorrection ? (
                      <Badge variant="warning">Needs correction</Badge>
                    ) : null}
                    {c.destinationInaccessible ? (
                      <Badge variant="danger">Link inaccessible</Badge>
                    ) : null}
                    {c.isDeadlinePassedNeedsCheck ? (
                      <Badge variant="warning">Deadline passed — verify</Badge>
                    ) : null}
                  </div>

                  <p className="text-xs text-foreground-muted">
                    {item.companyName} · {item.sourceCount} source
                    {item.sourceCount === 1 ? "" : "s"} · Discovered{" "}
                    <span className="tabular-nums">
                      {formatDateIST(item.firstDiscoveredAt)}
                    </span>
                    {item.originalPostedAt
                      ? ` · Posted ${formatDateIST(item.originalPostedAt)}`
                      : ""}
                    {item.sourceUpdatedAt
                      ? ` · Source updated ${formatDateIST(item.sourceUpdatedAt)}`
                      : ""}
                  </p>

                  <p className="text-[11px] tabular-nums text-foreground-subtle">
                    Last verified {formatDateIST(item.lastVerifiedAt)}
                    {item.nextVerificationDueAt
                      ? ` · Next due ${formatDateIST(item.nextVerificationDueAt)}`
                      : ""}
                    {item.applicationDeadline
                      ? ` · Deadline ${formatDateIST(item.applicationDeadline)}`
                      : " · Deadline not disclosed"}
                    {` · Interval: ${item.verificationIntervalDays ?? 7}d`}
                  </p>

                  {item.verificationNotes ? (
                    <p className="text-xs text-foreground-muted">
                      Note: {item.verificationNotes}
                    </p>
                  ) : null}
                </div>

                {activeBucket !== "recently_closed" &&
                item.status !== "closed" &&
                item.status !== "expired" &&
                item.status !== "archived" ? (
                  <VerificationActions
                    opportunityId={item.id}
                    currentIntervalDays={item.verificationIntervalDays ?? 7}
                    requiresCorrection={c.requiresCorrection}
                    destinationInaccessible={c.destinationInaccessible}
                  />
                ) : null}
              </article>
            );
          })
        )}
      </div>
    </AdminShell>
  );
}
