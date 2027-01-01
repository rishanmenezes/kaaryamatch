import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Eye } from "lucide-react";
import { requireAdminPageAccess } from "@/lib/admin-auth";
import {
  getAdminOpportunityById,
  getAdminReferenceBundle,
} from "@/lib/repositories/admin-repository";
import { formatDateTimeIST, statusLabels } from "@/lib/formatters";
import { AdminShell } from "@/components/admin/admin-shell";
import { OpportunityForm } from "@/components/admin/opportunity-form";
import { SourceReferencesPanel } from "@/components/admin/source-references-panel";
import {
  WorkplaceLocationPanel,
  type ExistingWorkplaceLocation,
} from "@/components/admin/workplace-location-panel";
import type { LocationPrecisionLevel } from "@/lib/geo/distance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function AdminEditJobPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }
  const { session, supabase } = await requireAdminPageAccess();

  const [record, reference, locRes] = await Promise.all([
    getAdminOpportunityById(supabase, id),
    getAdminReferenceBundle(supabase),
    supabase.rpc("admin_get_opportunity_location", { p_opportunity_id: id }),
  ]);

  const locMissingRpc =
    Boolean(locRes.error) &&
    (locRes.error?.code === "PGRST202" || locRes.error?.code === "42883");
  const existingLocRow =
    !locRes.error && Array.isArray(locRes.data) && locRes.data[0]
      ? (locRes.data[0] as {
          latitude: number;
          longitude: number;
          precision_level: LocationPrecisionLevel;
          display_label: string;
          geocoding_source: string;
          geocoded_at: string;
        })
      : null;
  const existingLocation: ExistingWorkplaceLocation | null = existingLocRow
    ? {
        latitude: existingLocRow.latitude,
        longitude: existingLocRow.longitude,
        precisionLevel: existingLocRow.precision_level,
        displayLabel: existingLocRow.display_label,
        geocodingSource: existingLocRow.geocoding_source,
        geocodedAt: existingLocRow.geocoded_at,
      }
    : null;

  if (!record) {
    notFound();
  }

  const isPublic =
    record.status === "published" ||
    record.status === "closing_soon" ||
    record.status === "closed";

  return (
    <AdminShell email={session.email} role={session.role}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/jobs"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground-muted hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to jobs</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/jobs/${record.id}/preview`}>
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preview</span>
            </Link>
          </Button>
          {isPublic ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/opportunities/${record.slug}`} target="_blank" rel="noopener noreferrer">
                <span>View live</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
          {record.title}
        </h1>
        <Badge
          variant={
            record.status === "published"
              ? "accent"
              : record.status === "closing_soon"
                ? "warning"
                : "neutral"
          }
        >
          {statusLabels[record.status]}
        </Badge>
      </div>

      <div className="mt-6 space-y-6">
        <OpportunityForm
          initial={record}
          reference={reference}
          canDelete={session.role === "super_admin"}
        />

        <WorkplaceLocationPanel
          opportunityId={record.id}
          workMode={record.workMode}
          initial={existingLocation}
          migrationPending={locMissingRpc}
        />

        <SourceReferencesPanel
          opportunityId={record.id}
          defaultApplicationUrl={record.officialApplicationUrl ?? ""}
          sources={reference.sources}
          references={record.sourceReferences}
        />

        {/* Private Audit History */}
        <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
          <h2 className="text-base font-semibold text-foreground">
            Private Status & Audit History
          </h2>
          <p className="mt-0.5 text-xs text-foreground-muted">
            Append-only change log visible exclusively to active administrators.
          </p>

          {record.statusHistory.length === 0 ? (
            <p className="mt-4 text-xs italic text-foreground-subtle">
              No status transitions recorded yet.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border rounded-md border border-border">
              {record.statusHistory.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-col gap-1 p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <span className="font-medium text-foreground">
                      {entry.fromStatus
                        ? `${statusLabels[entry.fromStatus]} → ${statusLabels[entry.toStatus]}`
                        : `Created as ${statusLabels[entry.toStatus]}`}
                    </span>
                    {entry.reason ? (
                      <p className="mt-0.5 text-foreground-muted">
                        {entry.reason}
                      </p>
                    ) : null}
                  </div>
                  <span className="shrink-0 tabular-nums text-foreground-subtle">
                    {formatDateTimeIST(entry.changedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
