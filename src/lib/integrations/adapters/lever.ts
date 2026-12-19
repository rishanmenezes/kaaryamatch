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

const leverPostingSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  hostedUrl: z.string().optional(),
  applyUrl: z.string().optional(),
  createdAt: z.union([z.number(), z.string()]).nullable().optional(),
  descriptionPlain: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  additionalPlain: z.string().nullable().optional(),
  workplaceType: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  state: z.string().nullable().optional(),
  visibility: z.string().nullable().optional(),
  distributionChannel: z.string().nullable().optional(),
  categories: z
    .object({
      commitment: z.string().nullable().optional(),
      department: z.string().nullable().optional(),
      location: z.string().nullable().optional(),
      team: z.string().nullable().optional(),
      allLocations: z.array(z.string()).optional(),
    })
    .nullable()
    .optional(),
  lists: z
    .array(
      z.object({
        text: z.string().optional(),
        content: z.string().optional(),
      })
    )
    .optional(),
  salaryRange: z
    .object({
      min: z.number().nullable().optional(),
      max: z.number().nullable().optional(),
      currency: z.string().nullable().optional(),
      interval: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
});

const leverResponseSchema = z.array(leverPostingSchema);

function getLeverHost(regionVariant: ConnectorRuntimeConfig["regionVariant"]): string {
  return regionVariant === "eu" ? "api.eu.lever.co" : "api.lever.co";
}

function isExternalPublishedLeverPosting(posting: z.infer<typeof leverPostingSchema>): boolean {
  if (posting.state && !["published", "open"].includes(posting.state.toLowerCase())) {
    return false;
  }
  if (posting.visibility && posting.visibility.toLowerCase() === "internal") {
    return false;
  }
  if (
    posting.distributionChannel &&
    ["internal", "unlisted", "private", "draft"].includes(
      posting.distributionChannel.toLowerCase()
    )
  ) {
    return false;
  }
  return true;
}

export const leverConnector: JobSourceConnector = {
  provider: "lever",
  displayName: "Lever Postings API",
  requiresApiCredentials: false,

  validateAuth(config: ConnectorRuntimeConfig): ConnectorAuthValidationResult {
    if (!isValidBoardToken(config.boardIdentifier)) {
      return {
        ok: false,
        status: "awaiting_authorization",
        message: "Provide a valid Lever site slug (from jobs.lever.co/{clientname}).",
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
        message: "Employer authorization confirmation required before activating this Lever board.",
      };
    }
    return {
      ok: true,
      status: "authorized",
      message: "Lever public postings channel ready (external published postings only).",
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
        message: "Invalid or missing Lever client slug.",
        requestsMade: 0,
        rateLimitEvents: 0,
        latencyMs: Date.now() - start,
      };
    }
    const host = getLeverHost(config.regionVariant);
    const slug = encodeURIComponent(config.boardIdentifier!.trim());
    const res = await safeProviderFetchJson(
      `https://${host}/v0/postings/${slug}?mode=json&limit=1`,
      { fetchImpl: options?.fetchImpl, timeoutMs: options?.timeoutMs, maxRetries: 1 }
    );
    if (!res.ok) {
      return {
        ok: false,
        status: res.status === 429 ? "degraded" : "unhealthy",
        message: res.errorMessage ?? "Lever health check failed.",
        requestsMade: res.requestsMade,
        rateLimitEvents: res.rateLimitEvents,
        latencyMs: Date.now() - start,
      };
    }
    const parsed = leverResponseSchema.safeParse(res.json);
    if (!parsed.success) {
      return {
        ok: false,
        status: "degraded",
        message: "Lever returned an unexpected JSON format.",
        requestsMade: res.requestsMade,
        rateLimitEvents: res.rateLimitEvents,
        latencyMs: Date.now() - start,
      };
    }
    return {
      ok: true,
      status: "healthy",
      message: `Lever (${host}) reachable and returning valid public JSON.`,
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
        errorMessage: "Invalid or missing Lever client slug.",
        partialErrors: [],
      };
    }

    const host = getLeverHost(config.regionVariant);
    const slug = encodeURIComponent(config.boardIdentifier!.trim());
    const pageSize = 50;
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
      const skip = page * pageSize;
      const res = await safeProviderFetchJson(
        `https://${host}/v0/postings/${slug}?mode=json&skip=${skip}&limit=${pageSize}`,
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
      const parsed = leverResponseSchema.safeParse(res.json);
      if (!parsed.success) {
        if (page === 0) {
          return {
            ok: false,
            opportunities: [],
            isCompleteAuthoritativeSnapshot: false,
            authoritativeClosedExternalIds: [],
            metrics: { requestsMade, rateLimitEvents, pagesFetched, excludedUnpublished, lastRateLimitRemaining },
            errorMessage: "Lever response failed schema validation.",
            partialErrors,
          };
        }
        partialErrors.push({ stage: "schema", message: "Lever page failed validation." });
        break;
      }

      for (const job of parsed.data) {
        if (!isExternalPublishedLeverPosting(job)) {
          excludedUnpublished += 1;
          continue;
        }

        const sourceUrl = normalizeSafeUrl(job.hostedUrl ?? job.applyUrl);
        const applyUrl = normalizeSafeUrl(job.applyUrl ?? job.hostedUrl);
        if (!sourceUrl || !applyUrl) {
          partialErrors.push({
            stage: "normalize",
            externalJobId: job.id,
            message: "Skipped posting with missing or unsafe hostedUrl/applyUrl.",
          });
          continue;
        }

        const listsText = (job.lists ?? [])
          .map((l) => htmlToPlainText(l.content ?? ""))
          .filter(Boolean);
        const plain = [
          job.descriptionPlain?.trim() || htmlToPlainText(job.description ?? ""),
          ...listsText,
          job.additionalPlain?.trim() || "",
        ]
          .filter(Boolean)
          .join("\n\n");

        const locations = Array.from(
          new Set(
            [job.categories?.location, ...(job.categories?.allLocations ?? [])]
              .map((v) => (typeof v === "string" ? v.trim() : ""))
              .filter(Boolean)
          )
        );

        const salary = job.salaryRange;
        const hasSalary =
          salary && (typeof salary.min === "number" || typeof salary.max === "number");
        const currency = salary?.currency?.toUpperCase() || null;
        const interval = salary?.interval?.toLowerCase() ?? "";
        const period =
          interval.includes("month")
            ? "monthly"
            : interval.includes("hour")
              ? "hourly"
              : interval.includes("year") || interval.includes("annual")
                ? "annual"
                : null;

        const compensationNotes =
          hasSalary && currency && currency !== "INR"
            ? `Disclosed by employer in ${currency} (${salary?.min ?? "?"}–${salary?.max ?? "?"} ${salary?.interval ?? ""}).`.trim()
            : null;

        opportunities.push({
          externalJobId: job.id,
          requisitionId: job.id,
          companyName: config.companyName?.trim() || config.displayLabel.trim(),
          title: job.text.trim(),
          descriptionPlain: config.allowFullDescription ? plain || null : null,
          descriptionSnippet: buildSnippet(plain),
          responsibilities: [],
          requiredSkills: [],
          categoryHint: job.categories?.department?.trim() || job.categories?.team?.trim() || null,
          experienceText: null,
          employmentType: mapExternalEmploymentType(job.categories?.commitment),
          workMode: mapExternalWorkMode(job.workplaceType ?? locations.join(" ")),
          compensationKind: hasSalary && currency === "INR" ? "salary_range" : "undisclosed",
          compensationCurrency: hasSalary ? currency : null,
          compensationMin:
            hasSalary && currency === "INR" && typeof salary?.min === "number"
              ? Math.max(0, salary.min)
              : null,
          compensationMax:
            hasSalary && currency === "INR" && typeof salary?.max === "number"
              ? Math.max(0, salary.max)
              : null,
          compensationPeriod: hasSalary && currency === "INR" ? period : null,
          compensationNotes,
          locationStrings: locations,
          countryCode: job.country?.trim().toUpperCase() || null,
          remoteEligibleCountries: [],
          isRemote: /\bremote\b/i.test(`${job.workplaceType ?? ""} ${locations.join(" ")}`),
          originalPostedAt: safeIsoTimestamp(job.createdAt ?? null),
          sourceUpdatedAt: null,
          sourceUrl,
          applicationUrl: applyUrl,
          sourcePlatform: "Lever",
          attributionNotice: `Listed via employer Lever board (${config.boardIdentifier!.trim()}).`,
          isPublishedAndListed: true,
          authoritativeStatus: "open",
          rawPayload: config.retainRawPayload ? (job as unknown as Record<string, unknown>) : null,
        });
      }

      if (parsed.data.length < pageSize) {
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
