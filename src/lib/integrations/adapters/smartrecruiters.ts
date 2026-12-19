import { z } from "zod";
import { safeProviderFetchJson } from "@/lib/integrations/http-client";
import {
  isValidBoardToken,
  mapExternalEmploymentType,
  mapExternalWorkMode,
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

const smartRecruitersPostingSchema = z.object({
  id: z.string().min(1),
  uuid: z.string().optional(),
  name: z.string().min(1),
  refNumber: z.string().nullable().optional(),
  releasedDate: z.string().nullable().optional(),
  visibility: z.string().nullable().optional(),
  company: z
    .object({
      name: z.string().nullable().optional(),
      identifier: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  location: z
    .object({
      city: z.string().nullable().optional(),
      region: z.string().nullable().optional(),
      country: z.string().nullable().optional(),
      remote: z.boolean().nullable().optional(),
      hybrid: z.boolean().nullable().optional(),
      fullLocation: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  department: z.object({ label: z.string().nullable().optional() }).nullable().optional(),
  typeOfEmployment: z.object({ label: z.string().nullable().optional() }).nullable().optional(),
  experienceLevel: z.object({ label: z.string().nullable().optional() }).nullable().optional(),
  ref: z.string().nullable().optional(),
});

const smartRecruitersResponseSchema = z.object({
  offset: z.number().optional(),
  limit: z.number().optional(),
  totalFound: z.number().optional(),
  content: z.array(smartRecruitersPostingSchema),
});

export const smartRecruitersConnector: JobSourceConnector = {
  provider: "smartrecruiters",
  displayName: "SmartRecruiters Posting API",
  requiresApiCredentials: false,

  validateAuth(config: ConnectorRuntimeConfig): ConnectorAuthValidationResult {
    if (!isValidBoardToken(config.boardIdentifier)) {
      return {
        ok: false,
        status: "awaiting_authorization",
        message: "Provide a valid SmartRecruiters company identifier (careers.smartrecruiters.com/{id}).",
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
        message: "Employer authorization confirmation required before activating this SmartRecruiters board.",
      };
    }
    return {
      ok: true,
      status: "authorized",
      message: "SmartRecruiters public postings endpoint ready (max 10 req/s, 8 concurrent).",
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
        message: "Invalid or missing SmartRecruiters company identifier.",
        requestsMade: 0,
        rateLimitEvents: 0,
        latencyMs: Date.now() - start,
      };
    }
    const id = encodeURIComponent(config.boardIdentifier!.trim());
    const res = await safeProviderFetchJson(
      `https://api.smartrecruiters.com/v1/companies/${id}/postings?offset=0&limit=1`,
      { fetchImpl: options?.fetchImpl, timeoutMs: options?.timeoutMs, maxRetries: 1 }
    );
    if (!res.ok) {
      return {
        ok: false,
        status: res.status === 429 ? "degraded" : "unhealthy",
        message: res.errorMessage ?? "SmartRecruiters health check failed.",
        requestsMade: res.requestsMade,
        rateLimitEvents: res.rateLimitEvents,
        latencyMs: Date.now() - start,
      };
    }
    const parsed = smartRecruitersResponseSchema.safeParse(res.json);
    if (!parsed.success) {
      return {
        ok: false,
        status: "degraded",
        message: "SmartRecruiters returned an unexpected JSON schema.",
        requestsMade: res.requestsMade,
        rateLimitEvents: res.rateLimitEvents,
        latencyMs: Date.now() - start,
      };
    }
    return {
      ok: true,
      status: "healthy",
      message: `SmartRecruiters reachable (${parsed.data.totalFound ?? parsed.data.content.length} total public postings).`,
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
        errorMessage: "Invalid or missing SmartRecruiters company identifier.",
        partialErrors: [],
      };
    }

    const companyId = config.boardIdentifier!.trim();
    const encodedId = encodeURIComponent(companyId);
    const limit = 100;
    const maxPages = Math.max(1, Math.min(20, config.maxPagesPerRun));

    const opportunities: NormalizedExternalOpportunity[] = [];
    const partialErrors: Array<{ stage: string; message: string; externalJobId?: string }> = [];
    let requestsMade = 0;
    let rateLimitEvents = 0;
    let pagesFetched = 0;
    let excludedUnpublished = 0;
    let lastRateLimitRemaining: number | null = null;
    let reachedEnd = false;

    for (let page = 0; page < maxPages; page += 1) {
      const offset = page * limit;
      const res = await safeProviderFetchJson(
        `https://api.smartrecruiters.com/v1/companies/${encodedId}/postings?offset=${offset}&limit=${limit}`,
        {
          fetchImpl: options?.fetchImpl,
          timeoutMs: options?.timeoutMs,
          maxRetries: options?.maxRetries ?? 2,
        }
      );

      requestsMade += res.requestsMade;
      rateLimitEvents += res.rateLimitEvents;
      if (res.rateLimitRemaining !== null) lastRateLimitRemaining = res.rateLimitRemaining;

      if (!res.ok) {
        if (page === 0) {
          return {
            ok: false,
            opportunities: [],
            isCompleteAuthoritativeSnapshot: false,
            authoritativeClosedExternalIds: [],
            metrics: { requestsMade, rateLimitEvents, pagesFetched, excludedUnpublished, lastRateLimitRemaining },
            errorMessage: res.errorMessage,
            errorStatusCode: res.status,
            partialErrors,
          };
        }
        partialErrors.push({ stage: "pagination", message: res.errorMessage ?? "Pagination failed." });
        break;
      }

      pagesFetched += 1;
      const parsed = smartRecruitersResponseSchema.safeParse(res.json);
      if (!parsed.success) {
        if (page === 0) {
          return {
            ok: false,
            opportunities: [],
            isCompleteAuthoritativeSnapshot: false,
            authoritativeClosedExternalIds: [],
            metrics: { requestsMade, rateLimitEvents, pagesFetched, excludedUnpublished, lastRateLimitRemaining },
            errorMessage: "SmartRecruiters response failed schema validation.",
            partialErrors,
          };
        }
        partialErrors.push({ stage: "schema", message: "SmartRecruiters page failed validation." });
        break;
      }

      for (const job of parsed.data.content) {
        if (job.visibility && job.visibility.toLowerCase() !== "public") {
          excludedUnpublished += 1;
          continue;
        }

        const publicUrl = `https://jobs.smartrecruiters.com/${encodedId}/${encodeURIComponent(job.id)}`;
        const locationStrings = Array.from(
          new Set(
            [
              job.location?.fullLocation,
              [job.location?.city, job.location?.region, job.location?.country]
                .filter(Boolean)
                .join(", "),
            ]
              .map((v) => (typeof v === "string" ? v.trim() : ""))
              .filter(Boolean)
          )
        );

        const modeHint = job.location?.hybrid
          ? "hybrid"
          : job.location?.remote
            ? "remote"
            : null;

        opportunities.push({
          externalJobId: job.id,
          requisitionId: job.refNumber?.trim() || job.id,
          companyName:
            config.companyName?.trim() ||
            job.company?.name?.trim() ||
            config.displayLabel.trim(),
          title: job.name.trim(),
          descriptionPlain: null,
          descriptionSnippet: null,
          responsibilities: [],
          requiredSkills: [],
          categoryHint: job.department?.label?.trim() || null,
          experienceText: job.experienceLevel?.label?.trim() || null,
          employmentType: mapExternalEmploymentType(job.typeOfEmployment?.label),
          workMode: mapExternalWorkMode(modeHint, Boolean(job.location?.remote)),
          compensationKind: "undisclosed",
          compensationCurrency: null,
          compensationMin: null,
          compensationMax: null,
          compensationPeriod: null,
          compensationNotes: null,
          locationStrings,
          countryCode: job.location?.country?.trim().toUpperCase() || null,
          remoteEligibleCountries: [],
          isRemote: Boolean(job.location?.remote),
          originalPostedAt: safeIsoTimestamp(job.releasedDate ?? null),
          sourceUpdatedAt: safeIsoTimestamp(job.releasedDate ?? null),
          sourceUrl: publicUrl,
          applicationUrl: publicUrl,
          sourcePlatform: "SmartRecruiters",
          attributionNotice: `Listed via employer SmartRecruiters board (${companyId}).`,
          isPublishedAndListed: true,
          authoritativeStatus: "open",
          rawPayload: config.retainRawPayload ? (job as unknown as Record<string, unknown>) : null,
        });
      }

      const totalFound = parsed.data.totalFound;
      if (
        parsed.data.content.length < limit ||
        (typeof totalFound === "number" && offset + parsed.data.content.length >= totalFound)
      ) {
        reachedEnd = true;
        break;
      }
    }

    return {
      ok: true,
      opportunities,
      isCompleteAuthoritativeSnapshot: reachedEnd && partialErrors.length === 0,
      authoritativeClosedExternalIds: [],
      metrics: {
        requestsMade,
        rateLimitEvents,
        pagesFetched,
        excludedUnpublished,
        lastRateLimitRemaining,
      },
      errorMessage: null,
      partialErrors,
    };
  },
};
