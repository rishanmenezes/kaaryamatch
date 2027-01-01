import { createHash } from "node:crypto";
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

const joobleJobSchema = z.object({
  id: z.union([z.number(), z.string()]).optional(),
  title: z.string().min(1),
  location: z.string().nullable().optional(),
  snippet: z.string().nullable().optional(),
  salary: z.string().nullable().optional(),
  source: z.string().nullable().optional(),
  type: z.string().nullable().optional(),
  link: z.string(),
  company: z.string().nullable().optional(),
  updated: z.string().nullable().optional(),
});

const joobleResponseSchema = z.object({
  totalCount: z.number().optional(),
  jobs: z.array(joobleJobSchema),
});

export function createJoobleIndiaConnector(
  apiKeyOverride?: string | null
): JobSourceConnector {
  const resolveKey = () =>
    apiKeyOverride !== undefined
      ? apiKeyOverride
      : process.env.JOOBLE_API_KEY?.trim() || null;

  return {
    provider: "jooble_india",
    displayName: "Jooble India REST API",
    requiresApiCredentials: true,

    validateAuth(config: ConnectorRuntimeConfig): ConnectorAuthValidationResult {
      if (
        config.authorizationStatus === "restricted" ||
        config.redistributionStatus === "restricted_no_republication"
      ) {
        return {
          ok: false,
          status: "restricted",
          message: "Jooble integration is restricted by governance policy.",
        };
      }
      if (!resolveKey()) {
        return {
          ok: false,
          status: "awaiting_credentials",
          message:
            "Missing server-only JOOBLE_API_KEY (register at in.jooble.org/api/about; free tier is 100 req/day).",
        };
      }
      if (!config.authorizationConfirmedAt) {
        return {
          ok: false,
          status: "awaiting_authorization",
          message: "Confirm Jooble regional terms and attribution obligations before enabling.",
        };
      }
      return {
        ok: true,
        status: "authorized",
        message: "Jooble India API key present (respect 100 req/day UTC quota).",
      };
    },

    async healthCheck(
      _config: ConnectorRuntimeConfig,
      options?: ConnectorFetchOptions
    ): Promise<ConnectorHealthResult> {
      const start = Date.now();
      const apiKey = resolveKey();
      if (!apiKey) {
        return {
          ok: false,
          status: "awaiting_credentials",
          message: "JOOBLE_API_KEY is not configured. Connector kept inactive (0 requests sent).",
          requestsMade: 0,
          rateLimitEvents: 0,
          latencyMs: Date.now() - start,
        };
      }

      const res = await safeProviderFetchJson(`https://in.jooble.org/api/${encodeURIComponent(apiKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keywords: options?.searchKeywords ?? "engineer",
          location: options?.searchLocation ?? "India",
          page: 1,
          ResultOnPage: 1,
        }),
        fetchImpl: options?.fetchImpl,
        timeoutMs: options?.timeoutMs,
        maxRetries: 0,
        secretsToRedact: [apiKey],
      });

      if (!res.ok) {
        return {
          ok: false,
          status: res.status === 429 ? "degraded" : "unhealthy",
          message: res.errorMessage ?? "Jooble India health check failed.",
          requestsMade: res.requestsMade,
          rateLimitEvents: res.rateLimitEvents,
          latencyMs: Date.now() - start,
        };
      }

      const parsed = joobleResponseSchema.safeParse(res.json);
      if (!parsed.success) {
        return {
          ok: false,
          status: "degraded",
          message: "Jooble India returned an unexpected JSON schema.",
          requestsMade: res.requestsMade,
          rateLimitEvents: res.rateLimitEvents,
          latencyMs: Date.now() - start,
        };
      }

      return {
        ok: true,
        status: "healthy",
        message: `Jooble India API reachable (returned ${parsed.data.jobs.length} job result(s)).`,
        requestsMade: res.requestsMade,
        rateLimitEvents: res.rateLimitEvents,
        latencyMs: Date.now() - start,
      };
    },

    async fetchPublishedJobs(
      config: ConnectorRuntimeConfig,
      options?: ConnectorFetchOptions
    ): Promise<ConnectorFetchResult> {
      const apiKey = resolveKey();
      if (!apiKey) {
        return {
          ok: false,
          opportunities: [],
          isCompleteAuthoritativeSnapshot: false,
          authoritativeClosedExternalIds: [],
          metrics: { requestsMade: 0, rateLimitEvents: 0, pagesFetched: 0, excludedUnpublished: 0, lastRateLimitRemaining: null },
          errorMessage: "JOOBLE_API_KEY is not configured. Register at in.jooble.org/api/about before syncing.",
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
        const res = await safeProviderFetchJson(
          `https://in.jooble.org/api/${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              keywords: options?.searchKeywords ?? "",
              location: options?.searchLocation ?? "India",
              page,
              ResultOnPage: 20,
            }),
            fetchImpl: options?.fetchImpl,
            timeoutMs: options?.timeoutMs,
            maxRetries: options?.maxRetries ?? 1,
            secretsToRedact: [apiKey],
          }
        );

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
        const parsed = joobleResponseSchema.safeParse(res.json);
        if (!parsed.success) {
          if (page === 1) {
            return {
              ok: false,
              opportunities: [],
              isCompleteAuthoritativeSnapshot: false,
              authoritativeClosedExternalIds: [],
              metrics: { requestsMade, rateLimitEvents, pagesFetched, excludedUnpublished: 0, lastRateLimitRemaining: null },
              errorMessage: "Jooble India response failed schema validation.",
              partialErrors,
            };
          }
          break;
        }

        for (const job of parsed.data.jobs) {
          const safeUrl = normalizeSafeUrl(job.link);
          if (!safeUrl) {
            partialErrors.push({
              stage: "normalize",
              externalJobId: job.id ? String(job.id) : undefined,
              message: "Skipped Jooble item with unsafe or missing link.",
            });
            continue;
          }
          const snippetPlain = buildSnippet(htmlToPlainText(job.snippet ?? ""));
          const extId = job.id
            ? String(job.id)
            : safeUrl.length > 200
              ? `sha256-${createHash("sha256").update(safeUrl).digest("hex")}`
              : safeUrl;
          opportunities.push({
            externalJobId: extId,
            requisitionId: job.id ? String(job.id) : null,
            companyName: job.company?.trim() || "Unknown employer",
            title: job.title.trim(),
            // Snippet-only by policy: never claim full JD from search widget snippets
            descriptionPlain: null,
            descriptionSnippet: snippetPlain,
            responsibilities: [],
            requiredSkills: [],
            categoryHint: null,
            experienceText: null,
            employmentType: mapExternalEmploymentType(job.type),
            workMode: null,
            compensationKind: "undisclosed",
            compensationCurrency: null,
            compensationMin: null,
            compensationMax: null,
            compensationPeriod: null,
            compensationNotes: job.salary?.trim() ? `Source salary text: ${job.salary.trim()}` : null,
            locationStrings: job.location?.trim() ? [job.location.trim()] : [],
            countryCode: null,
            remoteEligibleCountries: [],
            isRemote: /\bremote\b/i.test(job.location ?? ""),
            originalPostedAt: null,
            sourceUpdatedAt: safeIsoTimestamp(job.updated ?? null),
            sourceUrl: safeUrl,
            applicationUrl: safeUrl,
            sourcePlatform: job.source?.trim() ? `Jooble India (${job.source.trim()})` : "Jooble India",
            attributionNotice: "Via Jooble India — verify full posting on original destination.",
            isPublishedAndListed: true,
            authoritativeStatus: "unknown",
            rawPayload: config.retainRawPayload ? { id: extId, title: job.title, source: job.source } : null,
          });
        }

        if (parsed.data.jobs.length < 20) break;
      }

      return {
        ok: true,
        opportunities,
        // Search APIs are never a complete authoritative employer snapshot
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

export const joobleIndiaConnector = createJoobleIndiaConnector();
