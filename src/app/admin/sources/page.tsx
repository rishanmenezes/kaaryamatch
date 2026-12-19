import { requireAdminPageAccess } from "@/lib/admin-auth";
import { getIntegrationProviderCredentials } from "@/lib/env";
import { getProviderCredentialStatuses } from "@/lib/integrations/registry";
import {
  getAdminReferenceBundle,
  getIntegrationMonitoringSummary,
  listSourceIntegrationConfigs,
  listSourcePermissionReviews,
  listSourceSyncRuns,
} from "@/lib/repositories/admin-repository";
import { AdminShell } from "@/components/admin/admin-shell";
import { SourceManager } from "@/components/admin/source-manager";

export const dynamic = "force-dynamic";

export default async function AdminSourcesPage() {
  const { session, supabase } = await requireAdminPageAccess();
  const [reference, reviews, integrations, syncRuns, monitoring] =
    await Promise.all([
      getAdminReferenceBundle(supabase),
      listSourcePermissionReviews(supabase, 50),
      listSourceIntegrationConfigs(supabase),
      listSourceSyncRuns(supabase, 40),
      getIntegrationMonitoringSummary(supabase),
    ]);

  const credentials = getProviderCredentialStatuses();
  const hasCronSecret = getIntegrationProviderCredentials().hasCronSecret;

  return (
    <AdminShell email={session.email} role={session.role}>
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
          Sources, Integrations & Permissions
        </h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Manage source data rights, authorized employer ATS boards, API
          readiness, sync monitoring, and the audited provider compatibility
          matrix.
        </p>
      </div>

      <div className="mt-6">
        <SourceManager
          sources={reference.sources}
          companies={reference.companies}
          reviews={reviews}
          integrations={integrations}
          syncRuns={syncRuns}
          monitoring={monitoring}
          credentials={credentials}
          hasCronSecret={hasCronSecret}
        />
      </div>
    </AdminShell>
  );
}
