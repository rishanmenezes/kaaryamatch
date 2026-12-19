import { z } from "zod";
import { safeProviderFetchJson } from "@/lib/integrations/http-client";
import {
  buildSnippet,
  htmlToPlainText,
  mapExternalEmploymentType,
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

const adzunaJobSchema = z.object({
  id: z.union([z.number(), z.string()]),
  title: z.string().min(1),
  description: z.string().nullable().optional(),
  redirect_url: z.string(),
  created: z.string().nullable().optional(),
  contract_type: z.string().nullable().optional(),
  contract_time: z.string().nullable().optional(),
  salary_min: z.number().nullable().optional(),
  salary_max: z.number().nullable().optional(),
  company: z.object({ display_name: z.string().nullable().optional() }).nullable().optional(),
  category: z.object({ label: z.string().nullable().optional() }).nullable().optional(),
  location: z
    .object({
      display_name: z.string().nullable().optional(),
      area: z.array(z.string()).optional(),
    })
    .nullable()
    .optional(),
});

const adzunaResponseSchema = z.object({
  count: z.number().optional(),
  results: z.array(adzunaJobSchema),
});

export function createAdzunaIndiaConnector(credentialsOverride?: {
  appId: string | null;
  appKey: string | null;
}): JobSourceConnector {
  const resolveCreds = () => {
    if (credentialsOverride) return credentialsOverride;
    return {
      appId: process.env.ADZUNA_APP_ID?.trim() || null,
      appKey: process.env.ADZUNA_APP_KEY?.trim() || null,
    };
  };

  return {
    provider: "adzuna_india",
    displayName: "Adzuna India API",
    requiresApiCredentials: true,

    validateAuth(config: ConnectorRuntimeConfig): ConnectorAuthValidationResult {
      if (
        config.authorizationStatus === "restricted" ||
        config.redistributionStatus === "restricted_no_republication"
      ) {
        return {
          ok: false,
          status: "restricted",
          message: "Adzuna integration is restricted by governance policy.",
        };
      }
      const { appId, appKey } = resolveCreds();
      if (!appId || !appKey) {
        return {
          ok: false,
          status: "awaiting_credentials",
          message:
            "Missing server-only ADZUNA_APP_ID / ADZUNA_APP_KEY (commercial license required after 14-day trial).",
        };
      }
      if (!config.authorizationConfirmedAt) {
        return {
          ok: false,
          status: "awaiting_authorization",
          message:
            "Confirm Adzuna India license & mandatory 'Adzuna' (adzuna.in) attribution terms before enabling.",
        };
      }
      return {
        ok: true,
        status: "authorized",
        message: "Adzuna India credentials present (attribution to adzuna.in required).",
      };
    },

    async healthCheck(
      _config: ConnectorRuntimeConfig,
      options?: ConnectorFetchOptions
    ): Promise<ConnectorHealthResult> {
      const start = Date.now();
      const { appId, appKey } = resolveCreds();
      if (!appId || !appKey) {
        return {
          ok: false,
          status: "awaiting_credentials",
          message: "ADZUNA_APP_ID / ADZUNA_APP_KEY not configured. Connector inactive (0 requests sent).",
          requestsMade: 0,
          rateLimitEvents: 0,
          latencyMs: Date.now() - start,
        };
      }

      const url = new URL("https://api.adzuna.com/v1/api/jobs/in/search/1");
      url.searchParams.set("app_id", appId);
      url.searchParams.set("app_key", appKey);
      url.searchParams.set("results_per_page", "1");

      const res = await safeProviderFetchJson(url.toString(), {
        fetchImpl: options?.fetchImpl,
        timeoutMs: options?.timeoutMs,
        maxRetries: 0,
        secretsToRedact: [appId, appKey],
      });

      if (!res.ok) {
        return {
          ok: false,
          status: res.status === 429 ? "degraded" : "unhealthy",
          message: res.errorMessage ?? "Adzuna India health check failed.",
          requestsMade: res.requestsMade,
          rateLimitEvents: res.rateLimitEvents,
          latencyMs: Date.now() - start,
        };
      }

      const parsed = adzunaResponseSchema.safeParse(res.json);
      if (!parsed.success) {
        return {
          ok: false,
          status: "degraded",
          message: "Adzuna India returned an unexpected JSON schema.",
          requestsMade: res.requestsMade,
          rateLimitEvents: res.rateLimitEvents,
          latencyMs: Date.now() - start,
        };
      }

      return {
        ok: true,
        status: "healthy",
        message: "Adzuna India API reachable (ensure active commercial license post-trial).",
        requestsMade: res.requestsMade,
        rateLimitEvents: res.rateLimitEvents,
        latencyMs: Date.now() - start,
      };
    },

    async fetchPublishedJobs(
      config: ConnectorRuntimeConfig,
      options?: ConnectorFetchOptions
    ): Promise<ConnectorFetchResult> {
      const { appId, appKey } = resolveCreds();
      if (!appId || !appKey) {
        return {
          ok: false,
          opportunities: [],
          isCompleteAuthoritativeSnapshot: false,
          authoritativeClosedExternalIds: [],
          metrics: { requestsMade: 0, rateLimitEvents: 0, pagesFetched: 0, excludedUnpublished: 0, lastRateLimitRemaining: null },
          errorMessage: "ADZUNA_APP_ID / ADZUNA_APP_KEY are not configured. Paid license required after 14-day commercial trial.",
          partialErrors: [],
        };
      }

      const maxPages = Math.max(1, Math.min(3, config.maxPagesPerRun));
      const opportunities: NormalizedExternalOpportunity[] = [];
      const partialErrors: Array<{ stage: string; message: string; externalJobId?: string }> = [];
      let requestsMade = 0;
      let rateLimitEvents = 0;
      let pagesFetched = 0;

      for (let page = 1; page <= maxPages; page += 1) {
        const url = new URL(`https://api.adzuna.com/v1/api/jobs/in/search/${page}`);
        url.searchParams.set("app_id", appId);
        url.searchParams.set("app_key", appKey);
        url.searchParams.set("results_per_page", "20");
        if (options?.searchKeywords) url.searchParams.set("what", options.searchKeywords);
        if (options?.searchLocation) url.searchParams.set("where", options.searchLocation);

        const res = await safeProviderFetchJson(url.toString(), {
          fetchImpl: options?.fetchImpl,
          timeoutMs: options?.timeoutMs,
          maxRetries: options?.maxRetries ?? 1,
          secretsToRedact: [appId, appKey],
        });

        requestsMade += res.requestsMade;
        rateLimitEvents += res.rateLimitEvents;

        if (!res.ok) {
          if (page === 1) {
            return {
              ok: false,
              opportunities: [],
              isCompleteAuthoritativeSnapshot: false,
              authoritativeClosedExternalIds: [],
              metrics: { requestsMade, rateLimitEvents, pagesFetched, excludedUnpublished: 0, lastRateLimitRemaining: null },
              errorMessage: res.errorMessage,
              errorStatusCode: res.status,
              partialErrors,
            };
          }
          partialErrors.push({ stage: "pagination", message: res.errorMessage ?? "Pagination failed." });
          break;
        }

        pagesFetched += 1;
        const parsed = adzunaResponseSchema.safeParse(res.json);
        if (!parsed.success) {
          if (page === 1) {
            return {
              ok: false,
              opportunities: [],
              isCompleteAuthoritativeSnapshot: false,
              authoritativeClosedExternalIds: [],
              metrics: { requestsMade, rateLimitEvents, pagesFetched, excludedUnpublished: 0, lastRateLimitRemaining: null },
              errorMessage: "Adzuna India response failed schema validation.",
              partialErrors,
            };
          }
          break;
        }

        for (const job of parsed.data.results) {
          const safeUrl = normalizeSafeUrl(job.redirect_url);
          if (!safeUrl) {
            partialErrors.push({
              stage: "normalize",
              externalJobId: String(job.id),
              message: "Skipped Adzuna item with missing or unsafe redirect_url.",
            });
            continue;
          }

          const snippet = buildSnippet(htmlToPlainText(job.description ?? ""));
          const locationStrings = Array.from(
            new Set(
              [job.location?.display_name, ...(job.location?.area ?? [])]
                .map((v) => (typeof v === "string" ? v.trim() : ""))
                .filter(Boolean)
            )
          );
          const hasSalary =
            typeof job.salary_min === "number" || typeof job.salary_max === "number";

          opportunities.push({
            externalJobId: String(job.id),
            requisitionId: String(job.id),
            companyName: job.company?.display_name?.trim() || "Unknown employer",
            title: job.title.trim(),
            // Snippet-only by Adzuna terms (no mass warehousing of full descriptions)
            descriptionPlain: null,
            descriptionSnippet: snippet,
            responsibilities: [],
            requiredSkills: [],
            categoryHint: job.category?.label?.trim() || null,
            experienceText: null,
            employmentType: mapExternalEmploymentType(
              `${job.contract_time ?? ""} ${job.contract_type ?? ""}`
            ),
            workMode: null,
            compensationKind: hasSalary ? "salary_range" : "undisclosed",
            compensationCurrency: hasSalary ? "INR" : null,
            compensationMin: typeof job.salary_min === "number" ? Math.max(0, job.salary_min) : null,
            compensationMax: typeof job.salary_max === "number" ? Math.max(0, job.salary_max) : null,
            compensationPeriod: hasSalary ? "annual" : null,
            compensationNotes: hasSalary ? "Reported by Adzuna India API (INR annual)." : null,
            locationStrings,
            countryCode: "IN",
            remoteEligibleCountries: [],
            isRemote: /\bremote\b/i.test(locationStrings.join(" ")),
            originalPostedAt: safeIsoTimestamp(job.created ?? null),
            sourceUpdatedAt: safeIsoTimestamp(job.created ?? null),
            sourceUrl: safeUrl,
            applicationUrl: safeUrl,
            sourcePlatform: "Adzuna India",
            attributionNotice: "Jobs by Adzuna — https://www.adzuna.in",
            isPublishedAndListed: true,
            authoritativeStatus: "unknown",
            rawPayload: null, // Never retain raw Adzuna payloads without explicit raw-data license
          });
        }

        if (parsed.data.results.length < 20) break;
      }

      return {
        ok: true,
        opportunities,
        isCompleteAuthoritativeSnapshot: false,
        authoritativeClosedExternalIds: [],
        metrics: {
          requestsMade,
          rateLimitEvents,
          pagesFetched,
          excludedUnpublished: 0,
          lastRateLimitRemaining: null,
        },
        errorMessage: null,
        partialErrors,
      };
    },
  };
}

export const adzunaIndiaConnector = createAdzunaIndiaConnector();
