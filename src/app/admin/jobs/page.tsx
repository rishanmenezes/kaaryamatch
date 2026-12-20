import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { requireAdminPageAccess } from "@/lib/admin-auth";
import { listAdminOpportunities } from "@/lib/repositories/admin-repository";
import {
  employmentTypeLabels,
  formatDateIST,
  statusLabels,
} from "@/lib/formatters";
import { AdminShell } from "@/components/admin/admin-shell";
import { JobRowActions } from "@/components/admin/job-row-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

const STATUS_TABS = [
  { value: "all", label: "All" },
  { value: "published", label: "Published" },
  { value: "closing_soon", label: "Closing soon" },
  { value: "draft", label: "Drafts" },
  { value: "closed", label: "Closed" },
  { value: "archived", label: "Archived" },
] as const;

export default async function AdminJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const { session, supabase } = await requireAdminPageAccess();
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const status = params.status?.trim() || "all";

  const jobs = await listAdminOpportunities(supabase, { q, status });

  return (
    <AdminShell email={session.email} role={session.role}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
            Jobs
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Create, edit, preview, publish, close, and audit opportunities.
          </p>
        </div>

        <Button asChild size="sm">
          <Link href="/admin/jobs/new">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New opportunity</span>
          </Link>
        </Button>
      </div>

      {/* Filters */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => {
            const active = status === tab.value;
            const href =
              tab.value === "all"
                ? "/admin/jobs"
                : `/admin/jobs?status=${tab.value}`;
            return (
              <Link
                key={tab.value}
                href={href}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-strong bg-surface text-foreground-muted hover:bg-surface-muted"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>

        <form action="/admin/jobs" method="GET" className="flex items-center gap-2">
          {status !== "all" ? (
            <input type="hidden" name="status" value={status} />
          ) : null}
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground-subtle"
              aria-hidden="true"
            />
            <input
              name="q"
              type="search"
              aria-label="Search jobs by title, company, or city"
              defaultValue={q}
              placeholder="Search title, company, city..."
              className="h-9 w-56 rounded-md border border-border-strong bg-surface pl-8 pr-3 text-xs text-foreground placeholder:text-foreground-subtle"
            />
          </div>
          <Button type="submit" variant="outline" size="sm">
            Filter
          </Button>
        </form>
      </div>

      <div className="mt-5 overflow-hidden rounded-lg border border-border bg-surface">
        {jobs.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-foreground-subtle">
            No opportunities match your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wider text-foreground-subtle">
                <tr>
                  <th className="px-4 py-3 font-semibold">Opportunity</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Sources</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Verified</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/jobs/${job.id}/edit`}
                        className="font-medium text-foreground hover:text-accent hover:underline"
                      >
                        {job.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-foreground-muted">
                        {job.companyName}
                        {job.locationNames.length > 0
                          ? ` · ${job.locationNames.join(", ")}`
                          : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-foreground-muted">
                      {employmentTypeLabels[job.employmentType]}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-xs text-foreground-muted">
                      {job.sourceCount}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            job.status === "published"
                              ? "accent"
                              : job.status === "closing_soon"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {statusLabels[job.status]}
                        </Badge>
                        {job.needsReverification ? (
                          <Badge variant="warning">Re-verify</Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-xs text-foreground-subtle">
                      {formatDateIST(job.lastVerifiedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <JobRowActions
                        id={job.id}
                        slug={job.slug}
                        status={job.status}
                        needsReverification={job.needsReverification}
                        canDelete={session.role === "super_admin"}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
