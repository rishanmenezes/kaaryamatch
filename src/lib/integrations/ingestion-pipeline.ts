import crypto from "node:crypto";
import type {
  DuplicateMatchCandidate,
  GeoEligibilityStatus,
  IntakeStatus,
  SyncRunStatus,
  SyncRunTrigger,
} from "@/types/domain";
import {
  findPotentialDuplicates,
  type DuplicateCandidateSourceRecord,
} from "@/lib/duplicate-detection";
import { evaluateIndiaEligibility } from "@/lib/integrations/india-filter";
import { isProviderRestrictedCategory } from "@/lib/integrations/compatibility-matrix";
import {
  normalizedExternalOpportunitySchema,
  type ConnectorFetchOptions,
  type ConnectorRuntimeConfig,
  type JobSourceConnector,
  type NormalizedExternalOpportunity,
} from "@/lib/integrations/types";
import { sanitizeProviderError } from "@/lib/integrations/http-client";

export interface ExistingIngestedItemRecord {
  id: string;
  externalJobId: string;
  contentHash: string;
  isListedActive: boolean;
  intakeRecordId: string | null;
  linkedOpportunityId: string | null;
  intakeStatus: IntakeStatus | null;
}

export interface IngestionPersistenceAdapter {
  createSyncRun(input: {
    integrationConfigId: string;
    sourceId: string;
    provider: ConnectorRuntimeConfig["provider"];
    triggerType: SyncRunTrigger;
    startedByAdminId: string | null;
  }): Promise<{ ok: true; runId: string } | { ok: false; error: string; conflict?: boolean }>;

  finishSyncRun(input: {
    runId: string;
    integrationConfigId: string;
    status: SyncRunStatus;
    metrics: IngestionRunSummary;
    errorSummary: string | null;
    errorDetails: Array<{ stage: string; message: string; externalJobId?: string }>;
    durationMs: number;
    healthStatus:
      | "healthy"
      | "degraded"
      | "unhealthy"
      | "awaiting_credentials"
      | "awaiting_authorization"
      | "restricted";
    updateLastSuccess: boolean;
    updateLastFailure: boolean;
  }): Promise<void>;

  loadExistingIngestedItems(
    integrationConfigId: string
  ): Promise<ExistingIngestedItemRecord[]>;

  loadDuplicateCandidates(): Promise<DuplicateCandidateSourceRecord[]>;

  upsertIntakeFromExternal(input: {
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
  }): Promise<{ intakeId: string; created: boolean }>;

  upsertIngestedLedgerItem(input: {
    config: ConnectorRuntimeConfig;
    syncRunId: string;
    item: NormalizedExternalOpportunity;
    contentHash: string;
    geoStatus: GeoEligibilityStatus;
    geoReason: string;
    intakeRecordId: string | null;
    rawPayloadToStore: Record<string, unknown> | null;
  }): Promise<void>;

  markAuthoritativeClosures(input: {
    config: ConnectorRuntimeConfig;
    missingItems: ExistingIngestedItemRecord[];
    closedAtIso: string;
  }): Promise<number>;
}

export interface IngestionRunSummary {
  requestsMade: number;
  rateLimitEvents: number;
  pagesFetched: number;
  jobsFetched: number;
  jobsEligibleIndia: number;
  jobsQuarantinedAmbiguous: number;
  jobsRejectedNonIndia: number;
  jobsExcludedUnpublished: number;
  duplicatesDetected: number;
  intakeRecordsCreated: number;
  intakeRecordsUpdated: number;
  closedDetectedCount: number;
}

export interface IngestionPipelineResult {
  ok: boolean;
  runId: string | null;
  status: SyncRunStatus;
  summary: IngestionRunSummary;
  errorMessage: string | null;
  partialErrors: Array<{ stage: string; message: string; externalJobId?: string }>;
}

const MUTABLE_INTAKE_STATUSES: ReadonlySet<IntakeStatus> = new Set([
  "draft_intake",
  "extracted",
  "awaiting_review",
  "duplicate_flagged",
]);

export function computeContentHash(
  item: NormalizedExternalOpportunity,
  descriptionToStore: string
): string {
  const canonical = JSON.stringify({
    title: item.title.trim(),
    companyName: item.companyName.trim(),
    locations: [...item.locationStrings].sort(),
    workMode: item.workMode,
    employmentType: item.employmentType,
    requisitionId: item.requisitionId,
    sourceUrl: item.sourceUrl,
    applicationUrl: item.applicationUrl,
    compensationMin: item.compensationMin,
    compensationMax: item.compensationMax,
    compensationCurrency: item.compensationCurrency,
    description: descriptionToStore.slice(0, 4000),
    sourceUpdatedAt: item.sourceUpdatedAt,
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

function emptySummary(): IngestionRunSummary {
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

/**
 * Executes the Milestone 5 ingestion pipeline with strict safety invariants:
 *   Fetch → Validate access & permissions → Normalize → Zod validate →
 *   India-only filter → Duplicate detection → Retention policy →
 *   Idempotent pending-review intake upsert → Closure re-verification flagging.
 *
 * INVARIANTS:
 * - Never auto-publishes opportunities (writes strictly to job_intake_records).
 * - Never silently merges duplicates (flags duplicate_flagged for admin review).
 * - Never overwrites converted/attached/manually reviewed records.
 * - Never automatically closes public opportunities on absence (only marks
 *   authoritative_closed_at + needs_reverification = true for admin confirmation).
 */
export async function runIngestionPipeline(params: {
  config: ConnectorRuntimeConfig;
  connector: JobSourceConnector | null;
  persistence: IngestionPersistenceAdapter;
  triggerType: SyncRunTrigger;
  adminId: string | null;
  fetchOptions?: ConnectorFetchOptions;
  now?: Date;
}): Promise<IngestionPipelineResult> {
  const { config, connector, persistence, triggerType, adminId, fetchOptions } = params;
  const startMs = Date.now();
  const nowIso = (params.now ?? new Date()).toISOString();
  const summary = emptySummary();

  // 1. Validate source governance policy & explicit integration confirmation
  if (
    !connector ||
    config.provider === "manual_only" ||
    isProviderRestrictedCategory(config.sourceCategory) ||
    config.redistributionStatus === "restricted_no_republication" ||
    config.authorizationStatus === "restricted"
  ) {
    return {
      ok: false,
      runId: null,
      status: "blocked",
      summary,
      errorMessage:
        "Integration blocked: source is restricted, manual-only, or lacks redistribution permission.",
      partialErrors: [],
    };
  }

  if (!config.sourceIsActive) {
    return {
      ok: false,
      runId: null,
      status: "skipped",
      summary,
      errorMessage: "Discovery source is currently paused.",
      partialErrors: [],
    };
  }

  if (!config.isActive || !config.authorizationConfirmedAt) {
    return {
      ok: false,
      runId: null,
      status: "blocked",
      summary,
      errorMessage:
        "Integration is paused or awaiting explicit administrator authorization confirmation.",
      partialErrors: [],
    };
  }

  const authCheck = connector.validateAuth(config);
  if (!authCheck.ok) {
    const runAttempt = await persistence.createSyncRun({
      integrationConfigId: config.id,
      sourceId: config.sourceId,
      provider: config.provider,
      triggerType,
      startedByAdminId: adminId,
    });
    if (runAttempt.ok) {
      await persistence.finishSyncRun({
        runId: runAttempt.runId,
        integrationConfigId: config.id,
        status: authCheck.status === "restricted" ? "blocked" : "skipped",
        metrics: summary,
        errorSummary: authCheck.message,
        errorDetails: [],
        durationMs: Date.now() - startMs,
        healthStatus:
          authCheck.status === "awaiting_credentials"
            ? "awaiting_credentials"
            : authCheck.status === "restricted"
              ? "restricted"
              : "awaiting_authorization",
        updateLastSuccess: false,
        updateLastFailure: false,
      });
    }
    return {
      ok: false,
      runId: runAttempt.ok ? runAttempt.runId : null,
      status: authCheck.status === "restricted" ? "blocked" : "skipped",
      summary,
      errorMessage: authCheck.message,
      partialErrors: [],
    };
  }

  // 2. Acquire idempotent single-flight run lock via unique running index
  const runStart = await persistence.createSyncRun({
    integrationConfigId: config.id,
    sourceId: config.sourceId,
    provider: config.provider,
    triggerType,
    startedByAdminId: adminId,
  });

  if (!runStart.ok) {
    return {
      ok: false,
      runId: null,
      status: "skipped",
      summary,
      errorMessage: runStart.conflict
        ? "A sync run is already in progress for this board. Wait for it to finish."
        : runStart.error,
      partialErrors: [],
    };
  }

  const runId = runStart.runId;
  const errorDetails: Array<{ stage: string; message: string; externalJobId?: string }> = [];

  try {
    // 3. Fetch published jobs from provider adapter
    const fetchResult = await connector.fetchPublishedJobs(config, fetchOptions);
    summary.requestsMade = fetchResult.metrics.requestsMade;
    summary.rateLimitEvents = fetchResult.metrics.rateLimitEvents;
    summary.pagesFetched = fetchResult.metrics.pagesFetched;
    summary.jobsExcludedUnpublished = fetchResult.metrics.excludedUnpublished;
    errorDetails.push(...fetchResult.partialErrors);

    if (!fetchResult.ok) {
      const sanitized = sanitizeProviderError(
        fetchResult.errorMessage ?? "Connector fetch failed."
      );
      await persistence.finishSyncRun({
        runId,
        integrationConfigId: config.id,
        status: "failed",
        metrics: summary,
        errorSummary: sanitized,
        errorDetails,
        durationMs: Date.now() - startMs,
        healthStatus: fetchResult.errorStatusCode === 429 ? "degraded" : "unhealthy",
        updateLastSuccess: false,
        updateLastFailure: true,
      });
      return {
        ok: false,
        runId,
        status: "failed",
        summary,
        errorMessage: sanitized,
        partialErrors: errorDetails,
      };
    }

    summary.jobsFetched = fetchResult.opportunities.length;

    // 4. Load existing ledger + duplicate candidates once per run
    const [existingLedger, duplicateCandidates] = await Promise.all([
      persistence.loadExistingIngestedItems(config.id),
      persistence.loadDuplicateCandidates(),
    ]);
    const ledgerByExternalId = new Map(
      existingLedger.map((row) => [row.externalJobId, row])
    );
    const seenActiveExternalIds = new Set<string>();

    // 5. Validate, filter India-only, deduplicate, apply retention, upsert intake
    for (const rawItem of fetchResult.opportunities) {
      if (!rawItem.isPublishedAndListed || rawItem.authoritativeStatus === "closed") {
        summary.jobsExcludedUnpublished += 1;
        continue;
      }

      const validated = normalizedExternalOpportunitySchema.safeParse(rawItem);
      if (!validated.success) {
        errorDetails.push({
          stage: "validate",
          externalJobId: rawItem.externalJobId,
          message: "Normalized posting failed strict schema validation.",
        });
        continue;
      }

      const item = validated.data;
      seenActiveExternalIds.add(item.externalJobId);

      // India-only eligibility gate
      const geo = evaluateIndiaEligibility({
        locationStrings: item.locationStrings,
        countryCode: item.countryCode,
        remoteEligibleCountries: item.remoteEligibleCountries,
        title: item.title,
        isRemote: item.isRemote,
      });

      // Apply retention policy BEFORE hashing / storing
      const descriptionToStore = config.allowFullDescription
        ? item.descriptionPlain ?? item.descriptionSnippet ?? ""
        : item.descriptionSnippet ?? "";
      const rawPayloadToStore = config.retainRawPayload ? item.rawPayload : null;
      const contentHash = computeContentHash(item, descriptionToStore);

      if (geo.status === "rejected_non_india") {
        summary.jobsRejectedNonIndia += 1;
        await persistence.upsertIngestedLedgerItem({
          config,
          syncRunId: runId,
          item,
          contentHash,
          geoStatus: geo.status,
          geoReason: geo.reason,
          intakeRecordId: null,
          rawPayloadToStore: null, // Never retain raw payloads for rejected overseas listings
        });
        continue;
      }

      if (geo.status === "eligible_india") {
        summary.jobsEligibleIndia += 1;
      } else {
        summary.jobsQuarantinedAmbiguous += 1;
      }

      const existing = ledgerByExternalId.get(item.externalJobId) ?? null;

      // Idempotency: unchanged item already recorded and still active — just touch ledger
      if (existing && existing.contentHash === contentHash && existing.isListedActive) {
        await persistence.upsertIngestedLedgerItem({
          config,
          syncRunId: runId,
          item,
          contentHash,
          geoStatus: geo.status,
          geoReason: geo.reason,
          intakeRecordId: existing.intakeRecordId,
          rawPayloadToStore,
        });
        continue;
      }

      // Protection: never overwrite already converted/attached/unrelated/archived records
      if (
        existing &&
        existing.intakeStatus &&
        !MUTABLE_INTAKE_STATUSES.has(existing.intakeStatus)
      ) {
        await persistence.upsertIngestedLedgerItem({
          config,
          syncRunId: runId,
          item,
          contentHash,
          geoStatus: geo.status,
          geoReason: geo.reason,
          intakeRecordId: existing.intakeRecordId,
          rawPayloadToStore,
        });
        continue;
      }

      // Duplicate intelligence check (never auto-merges!)
      const matches = findPotentialDuplicates(
        {
          companyId: config.companyId,
          companyName: item.companyName,
          title: item.title,
          employmentType: item.employmentType,
          descriptionText: descriptionToStore,
          externalJobId: item.requisitionId ?? item.externalJobId,
          sourceUrl: item.sourceUrl,
          applicationUrl: item.applicationUrl,
        },
        duplicateCandidates
      );

      if (matches.length > 0) {
        summary.duplicatesDetected += 1;
      }

      const intakeStatus: IntakeStatus =
        matches.length > 0 ? "duplicate_flagged" : "awaiting_review";

      const noteParts = [
        `Ingested from ${item.sourcePlatform} (${config.displayLabel}).`,
        item.attributionNotice ?? null,
        geo.status === "ambiguous_review"
          ? `GEO REVIEW REQUIRED: ${geo.reason}`
          : null,
        item.compensationNotes ? `Compensation note: ${item.compensationNotes}` : null,
        item.experienceText ? `Experience: ${item.experienceText}` : null,
      ].filter(Boolean);

      const upserted = await persistence.upsertIntakeFromExternal({
        existingIntakeId: existing?.intakeRecordId ?? null,
        config,
        syncRunId: runId,
        item,
        descriptionToStore,
        geoStatus: geo.status,
        geoReason: geo.reason,
        duplicateMatches: matches,
        intakeStatus,
        adminNotes: noteParts.join(" "),
      });

      if (upserted.created) {
        summary.intakeRecordsCreated += 1;
      } else {
        summary.intakeRecordsUpdated += 1;
      }

      await persistence.upsertIngestedLedgerItem({
        config,
        syncRunId: runId,
        item,
        contentHash,
        geoStatus: geo.status,
        geoReason: geo.reason,
        intakeRecordId: upserted.intakeId,
        rawPayloadToStore,
      });
    }

    // 6. Authoritative closure detection ONLY on complete full-board snapshots
    // (Never automatically closes public listings — flags needs_reverification!)
    if (fetchResult.isCompleteAuthoritativeSnapshot) {
      const missingItems = existingLedger.filter(
        (row) => row.isListedActive && !seenActiveExternalIds.has(row.externalJobId)
      );
      if (missingItems.length > 0) {
        summary.closedDetectedCount = await persistence.markAuthoritativeClosures({
          config,
          missingItems,
          closedAtIso: nowIso,
        });
      }
    }

    const finalStatus: SyncRunStatus =
      errorDetails.length > 0 ? "partial" : "succeeded";
    await persistence.finishSyncRun({
      runId,
      integrationConfigId: config.id,
      status: finalStatus,
      metrics: summary,
      errorSummary:
        errorDetails.length > 0
          ? `${errorDetails.length} item-level warning(s) occurred during normalization.`
          : null,
      errorDetails: errorDetails.slice(0, 50),
      durationMs: Date.now() - startMs,
      healthStatus: errorDetails.length > 0 ? "degraded" : "healthy",
      updateLastSuccess: true,
      updateLastFailure: false,
    });

    return {
      ok: true,
      runId,
      status: finalStatus,
      summary,
      errorMessage: null,
      partialErrors: errorDetails,
    };
  } catch (err) {
    const message = sanitizeProviderError(
      err instanceof Error ? err.message : "Unexpected ingestion error."
    );
    await persistence.finishSyncRun({
      runId,
      integrationConfigId: config.id,
      status: "failed",
      metrics: summary,
      errorSummary: message,
      errorDetails,
      durationMs: Date.now() - startMs,
      healthStatus: "unhealthy",
      updateLastSuccess: false,
      updateLastFailure: true,
    });
    return {
      ok: false,
      runId,
      status: "failed",
      summary,
      errorMessage: message,
      partialErrors: errorDetails,
    };
  }
}
