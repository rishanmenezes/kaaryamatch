import { requireAdminPageAccess } from "@/lib/admin-auth";
import {
  getAdminReferenceBundle,
  listJobImportBatches,
} from "@/lib/repositories/admin-repository";
import { AdminShell } from "@/components/admin/admin-shell";
import { CsvImportWorkspace } from "@/components/admin/csv-import-workspace";

export const dynamic = "force-dynamic";

export default async function AdminImportsPage() {
  const { session, supabase } = await requireAdminPageAccess();
  const [reference, batches] = await Promise.all([
    getAdminReferenceBundle(supabase),
    listJobImportBatches(supabase, 30),
  ]);

  return (
    <AdminShell email={session.email} role={session.role}>
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
          Bulk CSV Import
        </h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Upload, map columns, validate URLs, detect duplicates and unknown
          companies, and stage valid rows strictly into the pending-review
          Intake Queue.
        </p>
      </div>

      <div className="mt-6">
        <CsvImportWorkspace
          sources={reference.sources}
          companies={reference.companies}
          batches={batches}
        />
      </div>
    </AdminShell>
  );
}
