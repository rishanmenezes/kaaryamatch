import { z } from "zod";
import type {
  CompensationKind,
  CompensationPeriod,
  ConnectorProvider,
  EmploymentType,
  IntegrationAuthStatus,
  IntegrationHealthStatus,
  SourceCategory,
  SourceRedistributionStatus,
  WorkMode,
} from "@/types/domain";

export const normalizedExternalOpportunitySchema = z.object({
  externalJobId: z.string().trim().min(1).max(200),
  requisitionId: z.string().trim().max(200).nullable().default(null),
  companyName: z.string().trim().min(1).max(200),
  title: z.string().trim().min(2).max(240),
  descriptionPlain: z.string().max(30000).nullable().default(null),
  descriptionSnippet: z.string().max(1000).nullable().default(null),
  responsibilities: z.array(z.string().trim().min(1).max(500)).max(40).default([]),
  requiredSkills: z.array(z.string().trim().min(1).max(120)).max(40).default([]),
  categoryHint: z.string().trim().max(120).nullable().default(null),
  experienceText: z.string().trim().max(200).nullable().default(null),
  employmentType: z
    .enum([
      "full_time",
      "internship",
      "off_campus",
      "campus_drive",
      "walk_in",
      "apprenticeship",
      "graduate_trainee",
      "government",
      "contract",
      "part_time",
    ])
    .nullable()
    .default(null),
  workMode: z.enum(["on_site", "hybrid", "remote"]).nullable().default(null),
  compensationKind: z
    .enum(["salary_range", "stipend_range", "pay_scale", "unpaid", "undisclosed"])
    .default("undisclosed"),
  compensationCurrency: z.string().trim().max(10).nullable().default(null),
  compensationMin: z.number().finite().nonnegative().nullable().default(null),
  compensationMax: z.number().finite().nonnegative().nullable().default(null),
  compensationPeriod: z.enum(["annual", "monthly", "hourly"]).nullable().default(null),
  compensationNotes: z.string().trim().max(400).nullable().default(null),
  locationStrings: z.array(z.string().trim().min(1).max(200)).default([]),
  countryCode: z.string().trim().max(10).nullable().default(null),
  remoteEligibleCountries: z.array(z.string().trim().min(1).max(120)).default([]),
  isRemote: z.boolean().default(false),
  originalPostedAt: z.string().datetime({ offset: true }).nullable().default(null),
  sourceUpdatedAt: z.string().datetime({ offset: true }).nullable().default(null),
  sourceUrl: z.string().url().refine((u) => /^https?:\/\//i.test(u)),
  applicationUrl: z.string().url().refine((u) => /^https?:\/\//i.test(u)),
  sourcePlatform: z.string().trim().min(1).max(120),
  attributionNotice: z.string().trim().max(300).nullable().default(null),
  isPublishedAndListed: z.boolean().default(true),
  authoritativeStatus: z.enum(["open", "closed", "unknown"]).default("open"),
  rawPayload: z.record(z.string(), z.unknown()).nullable().default(null),
});

export type NormalizedExternalOpportunity = z.infer<
  typeof normalizedExternalOpportunitySchema
>;

export interface ConnectorRuntimeConfig {
  id: string;
  sourceId: string;
  sourceCategory: SourceCategory;
  redistributionStatus: SourceRedistributionStatus;
  sourceIsActive: boolean;
  companyId: string | null;
  companyName: string | null;
  provider: ConnectorProvider;
  displayLabel: string;
  boardIdentifier: string | null;
  regionVariant: "global" | "eu" | "in";
  publicBoardUrl: string | null;
  authorizationStatus: IntegrationAuthStatus;
  authorizationConfirmedAt: string | null;
  retainRawPayload: boolean;
  allowFullDescription: boolean;
  maxPagesPerRun: number;
  isActive: boolean;
}

export interface ConnectorFetchMetrics {
  requestsMade: number;
  rateLimitEvents: number;
  pagesFetched: number;
  excludedUnpublished: number;
  lastRateLimitRemaining: number | null;
}

export interface ConnectorHealthResult {
  ok: boolean;
  status: IntegrationHealthStatus;
  message: string;
  requestsMade: number;
  rateLimitEvents: number;
  latencyMs: number;
}

export interface ConnectorAuthValidationResult {
  ok: boolean;
  status: IntegrationAuthStatus;
  message: string;
}

export interface ConnectorFetchResult {
  ok: boolean;
  opportunities: NormalizedExternalOpportunity[];
  /**
   * True ONLY when the connector successfully retrieved a complete authoritative
   * snapshot of all currently listed public postings for this board (safe to
   * detect absent postings as closed candidates). Never true for search/paged APIs
   * that hit `maxPagesPerRun` or encountered partial errors.
   */
  isCompleteAuthoritativeSnapshot: boolean;
  authoritativeClosedExternalIds: string[];
  metrics: ConnectorFetchMetrics;
  errorMessage: string | null;
  errorStatusCode?: number | null;
  partialErrors: Array<{ stage: string; message: string; externalJobId?: string }>;
}

export interface ConnectorFetchOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxRetries?: number;
  searchKeywords?: string;
  searchLocation?: string;
}

export interface JobSourceConnector {
  readonly provider: ConnectorProvider;
  readonly displayName: string;
  readonly requiresApiCredentials: boolean;
  validateAuth(config: ConnectorRuntimeConfig): ConnectorAuthValidationResult;
  healthCheck(
    config: ConnectorRuntimeConfig,
    options?: ConnectorFetchOptions
  ): Promise<ConnectorHealthResult>;
  fetchPublishedJobs(
    config: ConnectorRuntimeConfig,
    options?: ConnectorFetchOptions
  ): Promise<ConnectorFetchResult>;
}

export interface NormalizedCompensationFields {
  kind: CompensationKind;
  currency: string | null;
  min: number | null;
  max: number | null;
  period: CompensationPeriod | null;
  notes: string | null;
}

export interface NormalizedEmploymentFields {
  employmentType: EmploymentType | null;
  workMode: WorkMode | null;
}
