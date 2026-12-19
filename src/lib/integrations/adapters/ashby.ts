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

const ashbyJobSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  department: z.string().nullable().optional(),
  team: z.string().nullable().optional(),
  employmentType: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  secondaryLocations: z
    .array(
      z.object({
        location: z.string().nullable().optional(),
        address: z
          .object({
            postalAddress: z
              .object({
                addressCountry: z.string().nullable().optional(),
                addressLocality: z.string().nullable().optional(),
                addressRegion: z.string().nullable().optional(),
              })
              .nullable()
              .optional(),
          })
          .nullable()
          .optional(),
      })
    )
    .optional(),
  address: z
    .object({
      postalAddress: z
        .object({
          addressCountry: z.string().nullable().optional(),
          addressLocality: z.string().nullable().optional(),
          addressRegion: z.string().nullable().optional(),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
  isListed: z.boolean().optional(),
  isRemote: z.boolean().nullable().optional(),
  workplaceType: z.string().nullable().optional(),
  descriptionPlain: z.string().nullable().optional(),
  descriptionHtml: z.string().nullable().optional(),
  publishedAt: z.string().nullable().optional(),
  jobUrl: z.string().optional(),
  applyUrl: z.string().optional(),
  compensation: z
    .object({
      compensationTierSummary: z.string().nullable().optional(),
      scrapeableCompensationSalarySummary: z.string().nullable().optional(),
      summaryComponents: z
        .array(
          z.object({
            compensationType: z.string().nullable().optional(),
            currencyCode: z.string().nullable().optional(),
            interval: z.string().nullable().optional(),
            minValue: z.number().nullable().optional(),
            maxValue: z.number().nullable().optional(),
          })
        )
        .optional(),
    })
    .nullable()
    .optional(),
});

const ashbyResponseSchema = z.object({
  apiVersion: z.string().optional(),
  jobs: z.array(ashbyJobSchema),
});

export const ashbyConnector: JobSourceConnector = {
  provider: "ashby",
  displayName: "Ashby Public Job Posting API",
  requiresApiCredentials: false,

  validateAuth(config: ConnectorRuntimeConfig): ConnectorAuthValidationResult {
    if (!isValidBoardToken(config.boardIdentifier)) {
      return {
        ok: false,
        status: "awaiting_authorization",
        message: "Provide a valid Ashby job board name (from jobs.ashbyhq.com/{jobBoardName}).",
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
        message: "Ashby third-party distribution requires explicit employer opt-in confirmation.",
      };
    }
    return {
      ok: true,
      status: "authorized",
      message: "Ashby public posting API ready (listed-only filter enforced).",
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
        message: "Invalid or missing Ashby job board name.",
        requestsMade: 0,
        rateLimitEvents: 0,
        latencyMs: Date.now() - start,
      };
    }
    const board = encodeURIComponent(config.boardIdentifier!.trim());
    const res = await safeProviderFetchJson(
      `https://api.ashbyhq.com/posting-api/job-board/${board}`,
      { fetchImpl: options?.fetchImpl, timeoutMs: options?.timeoutMs, maxRetries: 1 }
    );
    if (!res.ok) {
      return {
        ok: false,
        status: res.status === 429 ? "degraded" : "unhealthy",
        message: res.errorMessage ?? "Ashby health check failed.",
        requestsMade: res.requestsMade,
        rateLimitEvents: res.rateLimitEvents,
        latencyMs: Date.now() - start,
      };
    }
    const parsed = ashbyResponseSchema.safeParse(res.json);
    if (!parsed.success) {
      return {
        ok: false,
        status: "degraded",
        message: "Ashby returned an unexpected JSON schema.",
        requestsMade: res.requestsMade,
        rateLimitEvents: res.rateLimitEvents,
        latencyMs: Date.now() - start,
      };
    }
    const listedCount = parsed.data.jobs.filter((j) => j.isListed === true).length;
    return {
      ok: true,
      status: "healthy",
      message: `Ashby board reachable (${listedCount} explicitly listed of ${parsed.data.jobs.length} returned).`,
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
        errorMessage: "Invalid or missing Ashby job board name.",
        partialErrors: [],
      };
    }

    const board = encodeURIComponent(config.boardIdentifier!.trim());
    const res = await safeProviderFetchJson(
      `https://api.ashbyhq.com/posting-api/job-board/${board}?includeCompensation=true`,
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

    const parsed = ashbyResponseSchema.safeParse(res.json);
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
        errorMessage: "Ashby response failed schema validation.",
        partialErrors: [],
      };
    }

    const opportunities: NormalizedExternalOpportunity[] = [];
    const partialErrors: Array<{ stage: string; message: string; externalJobId?: string }> = [];
    let excludedUnpublished = 0;

    for (const job of parsed.data.jobs) {
      // Strictly exclude unlisted, confidential, or unpublished postings!
      if (job.isListed !== true) {
        excludedUnpublished += 1;
        continue;
      }

      const sourceUrl = normalizeSafeUrl(job.jobUrl ?? job.applyUrl);
      const applyUrl = normalizeSafeUrl(job.applyUrl ?? job.jobUrl);
      if (!sourceUrl || !applyUrl) {
        partialErrors.push({
          stage: "normalize",
          externalJobId: job.id,
          message: "Skipped listed Ashby job with missing or unsafe jobUrl/applyUrl.",
        });
        continue;
      }

      const externalId =
        job.id?.trim() ||
        sourceUrl.split("/").filter(Boolean).pop() ||
        job.title.trim().toLowerCase().slice(0, 64);

      const plain =
        job.descriptionPlain?.trim() || htmlToPlainText(job.descriptionHtml ?? "");

      const locationStrings = Array.from(
        new Set(
          [
            job.location,
            job.address?.postalAddress?.addressLocality,
            job.address?.postalAddress?.addressRegion,
            job.address?.postalAddress?.addressCountry,
            ...(job.secondaryLocations ?? []).flatMap((s) => [
              s.location,
              s.address?.postalAddress?.addressLocality,
              s.address?.postalAddress?.addressCountry,
            ]),
          ]
            .map((v) => (typeof v === "string" ? v.trim() : ""))
            .filter(Boolean)
        )
      );

      const salaryComponent = job.compensation?.summaryComponents?.find(
        (c) =>
          c.compensationType?.toLowerCase() === "salary" &&
          (typeof c.minValue === "number" || typeof c.maxValue === "number")
      );
      const currency = salaryComponent?.currencyCode?.toUpperCase() || null;
      const isInr = currency === "INR";
      const interval = salaryComponent?.interval?.toLowerCase() ?? "";
      const period =
        interval.includes("month")
          ? "monthly"
          : interval.includes("hour")
            ? "hourly"
            : interval.includes("year") || interval.includes("annual")
              ? "annual"
              : null;
      const compNotes =
        job.compensation?.compensationTierSummary?.trim() ||
        (salaryComponent && !isInr
          ? `Disclosed in ${currency ?? "foreign currency"} (not converted to INR).`
          : null);

      opportunities.push({
        externalJobId: externalId,
        requisitionId: job.id?.trim() || null,
        companyName: config.companyName?.trim() || config.displayLabel.trim(),
        title: job.title.trim(),
        descriptionPlain: config.allowFullDescription ? plain || null : null,
        descriptionSnippet: buildSnippet(plain),
        responsibilities: [],
        requiredSkills: [],
        categoryHint: job.department?.trim() || job.team?.trim() || null,
        experienceText: null,
        employmentType: mapExternalEmploymentType(job.employmentType),
        workMode: mapExternalWorkMode(job.workplaceType, Boolean(job.isRemote)),
        compensationKind: isInr && salaryComponent ? "salary_range" : "undisclosed",
        compensationCurrency: currency,
        compensationMin:
          isInr && typeof salaryComponent?.minValue === "number"
            ? Math.max(0, salaryComponent.minValue)
            : null,
        compensationMax:
          isInr && typeof salaryComponent?.maxValue === "number"
            ? Math.max(0, salaryComponent.maxValue)
            : null,
        compensationPeriod: isInr ? period : null,
        compensationNotes: compNotes,
        locationStrings,
        countryCode: job.address?.postalAddress?.addressCountry?.trim().toUpperCase() || null,
        remoteEligibleCountries: [],
        isRemote: Boolean(job.isRemote),
        originalPostedAt: safeIsoTimestamp(job.publishedAt ?? null),
        sourceUpdatedAt: safeIsoTimestamp(job.publishedAt ?? null),
        sourceUrl,
        applicationUrl: applyUrl,
        sourcePlatform: "Ashby",
        attributionNotice: `Listed via employer Ashby board (${config.boardIdentifier!.trim()}).`,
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
        excludedUnpublished,
        lastRateLimitRemaining: res.rateLimitRemaining,
      },
      errorMessage: null,
      partialErrors,
    };
  },
};
