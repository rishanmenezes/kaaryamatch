import { z } from "zod";
import { safeProviderFetchJson } from "@/lib/integrations/http-client";
import {
  buildSnippet,
  htmlToPlainText,
  isValidBoardToken,
  mapExternalEmploymentType,
  mapExternalWorkMode,
  normalizeSafeUrl,
  safeIsoTimestamp,
} from "@/lib/integrations/adapters/html-utils";
import type {
  ConnectorAuthValidationResult,
  ConnectorFetchOptions,
  ConnectorFetchResult,
  ConnectorHealthResult,
  ConnectorRuntimeConfig,
  JobSourceConnector,
  NormalizedExternalOpportunity,
} from "@/lib/integrations/types";

const greenhouseJobSchema = z.object({
  id: z.union([z.number(), z.string()]),
  internal_job_id: z.union([z.number(), z.string()]).nullable().optional(),
  requisition_id: z.string().nullable().optional(),
  title: z.string().min(1),
  updated_at: z.string().nullable().optional(),
  first_published: z.string().nullable().optional(),
  absolute_url: z.string(),
  content: z.string().nullable().optional(),
  location: z.object({ name: z.string().nullable().optional() }).nullable().optional(),
  offices: z
    .array(
      z.object({
        name: z.string().nullable().optional(),
        location: z.string().nullable().optional(),
      })
    )
    .optional(),
  departments: z.array(z.object({ name: z.string().nullable().optional() })).optional(),
  metadata: z
    .array(
      z.object({
        name: z.string().nullable().optional(),
        value: z.unknown().optional(),
      })
    )
    .nullable()
    .optional(),
});

const greenhouseResponseSchema = z.object({
  jobs: z.array(greenhouseJobSchema),
});

export const greenhouseConnector: JobSourceConnector = {
  provider: "greenhouse",
  displayName: "Greenhouse Job Board API",
  requiresApiCredentials: false,

  validateAuth(config: ConnectorRuntimeConfig): ConnectorAuthValidationResult {
    if (!isValidBoardToken(config.boardIdentifier)) {
      return {
        ok: false,
        status: "awaiting_authorization",
        message: "Provide a valid Greenhouse board token (e.g., from boards.greenhouse.io/{token}).",
      };
    }
    if (
      config.authorizationStatus === "restricted" ||
      config.redistributionStatus === "restricted_no_republication"
    ) {
      return {
        ok: false,
        status: "restricted",
        message: "Source is restricted — integration blocked by governance policy.",
      };
    }
    if (!config.authorizationConfirmedAt) {
      return {
        ok: false,
        status: "awaiting_authorization",
        message: "Employer authorization confirmation required before activating this Greenhouse board.",
      };
    }
    return {
      ok: true,
      status: "authorized",
      message: "Greenhouse public board token ready (unauthenticated GET, employer opt-in recorded).",
    };
  },

  async healthCheck(
    config: ConnectorRuntimeConfig,
    options?: ConnectorFetchOptions
  ): Promise<ConnectorHealthResult> {
    const start = Date.now();
    if (!isValidBoardToken(config.boardIdentifier)) {
      return {
        ok: false,
        status: "unhealthy",
        message: "Invalid or missing Greenhouse board token.",
        requestsMade: 0,
        rateLimitEvents: 0,
        latencyMs: Date.now() - start,
      };
    }

    const token = encodeURIComponent(config.boardIdentifier!.trim());
    const res = await safeProviderFetchJson(
      `https://boards-api.greenhouse.io/v1/boards/${token}/jobs`,
      { fetchImpl: options?.fetchImpl, timeoutMs: options?.timeoutMs, maxRetries: 1 }
    );

    if (!res.ok) {
      return {
        ok: false,
        status: res.status === 429 ? "degraded" : "unhealthy",
        message: res.errorMessage ?? "Greenhouse health check failed.",
        requestsMade: res.requestsMade,
        rateLimitEvents: res.rateLimitEvents,
        latencyMs: Date.now() - start,
      };
    }

    const parsed = greenhouseResponseSchema.safeParse(res.json);
    if (!parsed.success) {
      return {
        ok: false,
        status: "degraded",
        message: "Greenhouse returned an unexpected JSON schema.",
        requestsMade: res.requestsMade,
        rateLimitEvents: res.rateLimitEvents,
        latencyMs: Date.now() - start,
      };
    }

    return {
      ok: true,
      status: "healthy",
      message: `Greenhouse board reachable (${parsed.data.jobs.length} public postings listed before India filter).`,
      requestsMade: res.requestsMade,
      rateLimitEvents: res.rateLimitEvents,
      latencyMs: Date.now() - start,
    };
  },

  async fetchPublishedJobs(
    config: ConnectorRuntimeConfig,
    options?: ConnectorFetchOptions
  ): Promise<ConnectorFetchResult> {
    if (!isValidBoardToken(config.boardIdentifier)) {
      return {
        ok: false,
        opportunities: [],
        isCompleteAuthoritativeSnapshot: false,
        authoritativeClosedExternalIds: [],
        metrics: { requestsMade: 0, rateLimitEvents: 0, pagesFetched: 0, excludedUnpublished: 0, lastRateLimitRemaining: null },
        errorMessage: "Invalid or missing Greenhouse board token.",
        partialErrors: [],
      };
    }

    const token = encodeURIComponent(config.boardIdentifier!.trim());
    const res = await safeProviderFetchJson(
      `https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`,
      {
        fetchImpl: options?.fetchImpl,
        timeoutMs: options?.timeoutMs,
        maxRetries: options?.maxRetries ?? 2,
      }
    );

    if (!res.ok) {
      return {
        ok: false,
        opportunities: [],
        isCompleteAuthoritativeSnapshot: false,
        authoritativeClosedExternalIds: [],
        metrics: {
          requestsMade: res.requestsMade,
          rateLimitEvents: res.rateLimitEvents,
          pagesFetched: 0,
          excludedUnpublished: 0,
          lastRateLimitRemaining: res.rateLimitRemaining,
        },
        errorMessage: res.errorMessage,
        errorStatusCode: res.status,
        partialErrors: [],
      };
    }

    const parsed = greenhouseResponseSchema.safeParse(res.json);
    if (!parsed.success) {
      return {
        ok: false,
        opportunities: [],
        isCompleteAuthoritativeSnapshot: false,
        authoritativeClosedExternalIds: [],
        metrics: {
          requestsMade: res.requestsMade,
          rateLimitEvents: res.rateLimitEvents,
          pagesFetched: 1,
          excludedUnpublished: 0,
          lastRateLimitRemaining: res.rateLimitRemaining,
        },
        errorMessage: "Greenhouse response failed schema validation.",
        partialErrors: [],
      };
    }

    const opportunities: NormalizedExternalOpportunity[] = [];
    const partialErrors: Array<{ stage: string; message: string; externalJobId?: string }> = [];

    for (const job of parsed.data.jobs) {
      const safeUrl = normalizeSafeUrl(job.absolute_url);
      if (!safeUrl) {
        partialErrors.push({
          stage: "normalize",
          externalJobId: String(job.id),
          message: "Skipped posting with missing or unsafe absolute_url.",
        });
        continue;
      }

      const plain = htmlToPlainText(job.content ?? "");
      const locationStrings = Array.from(
        new Set(
          [
            job.location?.name,
            ...(job.offices ?? []).flatMap((o) => [o.name, o.location]),
          ]
            .map((v) => (typeof v === "string" ? v.trim() : ""))
            .filter(Boolean)
        )
      );

      let empTypeRaw: string | null = null;
      for (const m of job.metadata ?? []) {
        if (m.name && /employment|type|commitment/i.test(m.name) && typeof m.value === "string") {
          empTypeRaw = m.value;
          break;
        }
      }

      opportunities.push({
        externalJobId: String(job.id),
        requisitionId: job.requisition_id?.trim() || null,
        companyName: config.companyName?.trim() || config.displayLabel.trim(),
        title: job.title.trim(),
        descriptionPlain: config.allowFullDescription ? plain || null : null,
        descriptionSnippet: buildSnippet(plain),
        responsibilities: [],
        requiredSkills: [],
        categoryHint: job.departments?.[0]?.name?.trim() || null,
        experienceText: null,
        employmentType: mapExternalEmploymentType(empTypeRaw),
        workMode: mapExternalWorkMode(locationStrings.join(" ")),
        compensationKind: "undisclosed",
        compensationCurrency: null,
        compensationMin: null,
        compensationMax: null,
        compensationPeriod: null,
        compensationNotes: null,
        locationStrings,
        countryCode: null,
        remoteEligibleCountries: [],
        isRemote: /\bremote\b/i.test(locationStrings.join(" ")),
        originalPostedAt: safeIsoTimestamp(job.first_published ?? null),
        sourceUpdatedAt: safeIsoTimestamp(job.updated_at ?? null),
        sourceUrl: safeUrl,
        applicationUrl: safeUrl,
        sourcePlatform: "Greenhouse",
        attributionNotice: `Listed via employer Greenhouse board (${config.boardIdentifier!.trim()}).`,
        isPublishedAndListed: true,
        authoritativeStatus: "open",
        rawPayload: config.retainRawPayload ? (job as unknown as Record<string, unknown>) : null,
      });
    }

    return {
      ok: true,
      opportunities,
      isCompleteAuthoritativeSnapshot: partialErrors.length === 0,
      authoritativeClosedExternalIds: [],
      metrics: {
        requestsMade: res.requestsMade,
        rateLimitEvents: res.rateLimitEvents,
        pagesFetched: 1,
        excludedUnpublished: 0,
        lastRateLimitRemaining: res.rateLimitRemaining,
      },
      errorMessage: null,
      partialErrors,
    };
  },
};
