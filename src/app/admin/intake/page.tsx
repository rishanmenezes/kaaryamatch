import { getAiExtractionConfig } from "@/lib/env";
import { requireAdminPageAccess } from "@/lib/admin-auth";
import {
  getAdminReferenceBundle,
  listDuplicateAuditEvents,
  listJobIntakeRecords,
} from "@/lib/repositories/admin-repository";
import { AdminShell } from "@/components/admin/admin-shell";
import { IntakeWorkspace } from "@/components/admin/intake-workspace";

export const dynamic = "force-dynamic";

export default async function AdminIntakePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const activeStatus = status && status.length > 0 ? status : "all";

  const { session, supabase } = await requireAdminPageAccess();
  const [reference, records, auditEvents] = await Promise.all([
    getAdminReferenceBundle(supabase),
    listJobIntakeRecords(supabase, { status: activeStatus, limit: 100 }),
    listDuplicateAuditEvents(supabase, 30),
  ]);

  const aiCfg = getAiExtractionConfig();
  const aiProviderLabel =
    aiCfg.provider === "gemini"
      ? `Gemini (${aiCfg.model})`
      : aiCfg.provider === "openai_compatible"
        ? `OpenAI-compatible (${aiCfg.model})`
        : "Deterministic heuristic (no AI key set)";

  return (
    <AdminShell email={session.email} role={session.role}>
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
          Job Intake & Extraction Workspace
        </h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Manually collect, structure, deduplicate, and review opportunities
          before creating canonical listings. Nothing is auto-published.
        </p>
      </div>

      <div className="mt-6">
        <IntakeWorkspace
          reference={reference}
          initialRecords={records}
          auditEvents={auditEvents}
          aiProviderLabel={aiProviderLabel}
          initialStatusFilter={activeStatus}
        />
      </div>
    </AdminShell>
  );
}
