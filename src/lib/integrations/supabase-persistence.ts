import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  DuplicateMatchCandidate,
  GeoEligibilityStatus,
  IntakeStatus,
  SyncRunStatus,
  SyncRunTrigger,
} from "@/types/domain";
import { listDuplicateProbeRecords } from "@/lib/repositories/admin-repository";
import { computeNextScheduledSyncAt } from "@/lib/integrations/scheduler";
import type {
  ExistingIngestedItemRecord,
  IngestionPersistenceAdapter,
  IngestionRunSummary,
} from "@/lib/integrations/ingestion-pipeline";
import type {
  ConnectorRuntimeConfig,
  NormalizedExternalOpportunity,
} from "@/lib/integrations/types";

export function createSupabaseIngestionPersistence(
  supabase: SupabaseClient,
  syncIntervalMinutes: number
): IngestionPersistenceAdapter {
  return {
    async createSyncRun(input) {
      const { data, error } = await supabase
        .from("source_sync_runs")
        .insert({
          integration_config_id: input.integrationConfigId,
          source_id: input.sourceId,
          provider: input.provider,
          trigger_type: input.triggerType as SyncRunTrigger,
          status: "running" as SyncRunStatus,
          started_by_admin_id: input.startedByAdminId,
        })
        .select("id")
        .single();

      if (error) {
        const isConflict = error.code === "23505";
        return { ok: false, error: error.message, conflict: isConflict };
      }

      return { ok: true, runId: data.id as string };
    },

    async finishSyncRun(input) {
      const nowIso = new Date().toISOString();
      const { error: runUpdateError } = await supabase
        .from("source_sync_runs")
        .update({
          status: input.status,
          requests_made: input.metrics.requestsMade,
          rate_limit_events: input.metrics.rateLimitEvents,
          pages_fetched: input.metrics.pagesFetched,
          jobs_fetched: input.metrics.jobsFetched,
          jobs_eligible_india: input.metrics.jobsEligibleIndia,
          jobs_quarantined_ambiguous: input.metrics.jobsQuarantinedAmbiguous,
          jobs_rejected_non_india: input.metrics.jobsRejectedNonIndia,
          jobs_excluded_unpublished: input.metrics.jobsExcludedUnpublished,
          duplicates_detected: input.metrics.duplicatesDetected,
          intake_records_created: input.metrics.intakeRecordsCreated,
          intake_records_updated: input.metrics.intakeRecordsUpdated,
          closed_detected_count: input.metrics.closedDetectedCount,
          error_summary: input.errorSummary,
          error_details: input.errorDetails,
          duration_ms: input.durationMs,
          finished_at: nowIso,
        })
        .eq("id", input.runId);
      if (runUpdateError) {
        console.error("Failed to finalize sync run:", runUpdateError.message);
      }

      const configPatch: Record<string, unknown> = {
        last_sync_at: nowIso,
        last_health_status: input.healthStatus,
        last_health_checked_at: nowIso,
        next_scheduled_sync_at: computeNextScheduledSyncAt(syncIntervalMinutes),
      };

      if (input.updateLastSuccess) {
        configPatch.last_success_at = nowIso;
        configPatch.last_error_message = null;
      }
      if (input.updateLastFailure) {
        configPatch.last_failure_at = nowIso;
        configPatch.last_error_message = input.errorSummary;
      }

      const { error: configUpdateError } = await supabase
        .from("source_integration_configs")
        .update(configPatch)
        .eq("id", input.integrationConfigId);
      if (configUpdateError) {
        console.error("Failed to update integration config timestamps:", configUpdateError.message);
      }
    },

    async loadExistingIngestedItems(
      integrationConfigId: string
    ): Promise<ExistingIngestedItemRecord[]> {
      const { data, error } = await supabase
        .from("source_ingested_items")
        .select(
          `id, external_job_id, content_hash, is_listed_active,
           intake_record_id, linked_opportunity_id,
           job_intake_records ( intake_status )`
        )
        .eq("integration_config_id", integrationConfigId);

      if (error || !data) return [];

      return (data as unknown as Array<{
        id: string;
        external_job_id: string;
        content_hash: string;
        is_listed_active: boolean;
        intake_record_id: string | null;
        linked_opportunity_id: string | null;
        job_intake_records: { intake_status: IntakeStatus } | null;
      }>).map((row) => ({
        id: row.id,
        externalJobId: row.external_job_id,
        contentHash: row.content_hash,
        isListedActive: Boolean(row.is_listed_active),
        intakeRecordId: row.intake_record_id,
        linkedOpportunityId: row.linked_opportunity_id,
        intakeStatus: row.job_intake_records?.intake_status ?? null,
      }));
    },

    async loadDuplicateCandidates() {
      return listDuplicateProbeRecords(supabase);
    },

    async upsertIntakeFromExternal(input: {
      existingIntakeId: string | null;
      config: ConnectorRuntimeConfig;
      syncRunId: string;
      item: NormalizedExternalOpportunity;
      descriptionToStore: string;
      geoStatus: GeoEligibilityStatus;
      geoReason: string;
      duplicateMatches: DuplicateMatchCandidate[];
      intakeStatus: IntakeStatus;
      adminNotes: string;
    }) {
      const locationText = input.item.locationStrings.join("; ").slice(0, 300) || null;
      const payload = {
        title: input.item.title.slice(0, 200),
        company_id: input.config.companyId,
        proposed_company_name: input.config.companyId ? null : input.item.companyName.slice(0, 160),
        source_id: input.config.sourceId,
        source_url: input.item.sourceUrl,
        official_application_url: input.item.applicationUrl,
        external_job_id: (input.item.requisitionId ?? input.item.externalJobId).slice(0, 120),
        employment_type: input.item.employmentType,
        work_mode: input.item.workMode,
        location_text: locationText,
        raw_description: input.descriptionToStore.slice(0, 30000),
        admin_notes: input.adminNotes.slice(0, 2000),
        intake_status: input.intakeStatus,
        duplicate_matches: input.duplicateMatches,
        integration_config_id: input.config.id,
        sync_run_id: input.syncRunId,
        geo_eligibility: input.geoStatus,
        geo_reason: input.geoReason.slice(0, 500),
      };

      if (input.existingIntakeId) {
        const { data: updated, error } = await supabase
          .from("job_intake_records")
          .update(payload)
          .eq("id", input.existingIntakeId)
          .select("id")
          .maybeSingle();
        if (error) {
          throw new Error(error.message || "Failed to update existing intake record.");
        }
        if (updated?.id) {
          return { intakeId: input.existingIntakeId, created: false };
        }
      }

      const { data, error } = await supabase
        .from("job_intake_records")
        .insert(payload)
        .select("id")
        .single();

      if (error || !data) {
        throw new Error(error?.message ?? "Failed to create pending-review intake record.");
      }

      return { intakeId: data.id as string, created: true };
    },

    async upsertIngestedLedgerItem(input) {
      const nowIso = new Date().toISOString();
      const { error: ledgerError } = await supabase
        .from("source_ingested_items")
        .upsert(
          {
            integration_config_id: input.config.id,
            source_id: input.config.sourceId,
            external_job_id: input.item.externalJobId,
            content_hash: input.contentHash,
            normalized_title: input.item.title.slice(0, 240),
            source_url: input.item.sourceUrl,
            application_url: input.item.applicationUrl,
            geo_status: input.geoStatus,
            geo_reason: input.geoReason.slice(0, 500),
            is_listed_active: true,
            authoritative_closed_at: null,
            source_updated_at: input.item.sourceUpdatedAt,
            intake_record_id: input.intakeRecordId,
            raw_payload: input.rawPayloadToStore,
            last_seen_at: nowIso,
            last_sync_run_id: input.syncRunId,
          },
          { onConflict: "integration_config_id,external_job_id" }
        );
      if (ledgerError) {
        throw new Error(ledgerError.message || "Failed to upsert ingested source ledger item.");
      }
    },

    async markAuthoritativeClosures(input) {
      let count = 0;
      for (const missing of input.missingItems) {
        const { error } = await supabase
          .from("source_ingested_items")
          .update({
            is_listed_active: false,
            authoritative_closed_at: input.closedAtIso,
          })
          .eq("id", missing.id);

        if (!error) {
          count += 1;
          // NEVER auto-close public opportunities! Only flag for admin re-verification.
          if (missing.linkedOpportunityId) {
            await supabase
              .from("opportunities")
              .update({ needs_reverification: true })
              .eq("id", missing.linkedOpportunityId);
          }
        }
      }
      return count;
    },
  };
}

export function buildEmptyRunSummary(): IngestionRunSummary {
  return {
    requestsMade: 0,
    rateLimitEvents: 0,
    pagesFetched: 0,
    jobsFetched: 0,
    jobsEligibleIndia: 0,
    jobsQuarantinedAmbiguous: 0,
    jobsRejectedNonIndia: 0,
    jobsExcludedUnpublished: 0,
    duplicatesDetected: 0,
    intakeRecordsCreated: 0,
    intakeRecordsUpdated: 0,
    closedDetectedCount: 0,
  };
}
