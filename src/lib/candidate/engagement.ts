import { z } from "zod";
import type {
  Compensation,
  EmploymentType,
  ExperienceBand,
  OpportunityStatus,
  SectorType,
  WorkMode,
} from "@/types/domain";
import {
  EMPLOYMENT_TYPES,
  EXPERIENCE_FILTER_OPTIONS,
  SORT_OPTIONS,
  WORK_MODES,
  type ExperienceFilterOption,
  type OpportunityQuery,
  type SortOption,
} from "@/lib/filters";

export const SAVED_OPPORTUNITIES_STORAGE_KEY = "kaaryamatch.saved_opportunities.v1";
export const SAVED_SEARCHES_STORAGE_KEY = "kaaryamatch.saved_searches.v1";
export const RECENTLY_VIEWED_STORAGE_KEY = "kaaryamatch.recently_viewed.v1";
export const FOLLOWED_COMPANIES_STORAGE_KEY = "kaaryamatch.followed_companies.v1";

export const MAX_RECENTLY_VIEWED = 20;
export const MAX_SAVED_SEARCHES = 25;
export const MAX_FOLLOWED_COMPANIES = 50;

const OPPORTUNITY_STATUSES = [
  "draft",
  "published",
  "closing_soon",
  "closed",
  "expired",
  "archived",
] as const satisfies readonly OpportunityStatus[];

const SECTOR_TYPES = [
  "private",
  "public_sector",
  "government",
  "non_profit",
] as const satisfies readonly SectorType[];

/**
 * Backward-compatible saved job snapshot stored exclusively in browser localStorage.
 * Never uploaded to any server.
 */
export interface SavedOpportunitySnapshot {
  id: string;
  slug: string;
  title: string;
  companyId?: string;
  companyName: string;
  companySlug: string;
  companyLogoUrl?: string | null;
  employmentType: EmploymentType;
  workMode: WorkMode;
  locationText: string;
  experienceBand: ExperienceBand;
  minExperienceYears: number | null;
  maxExperienceYears: number | null;
  graduationBatches: number[] | null;
  compensation: Compensation;
  applicationDeadline: string | null;
  lastVerifiedAt: string;
  sourceCount: number;
  status?: OpportunityStatus;
  savedAt: string;
}

const savedOpportunitySchema = z.object({
  id: z.string().min(1).max(160),
  slug: z.string().min(1).max(240),
  title: z.string().min(1).max(240),
  companyId: z.string().max(160).optional(),
  companyName: z.string().min(1).max(200),
  companySlug: z.string().min(1).max(200),
  companyLogoUrl: z.string().nullable().optional(),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  workMode: z.enum(WORK_MODES),
  locationText: z.string().max(240).default("Not specified"),
  experienceBand: z.enum(["fresher", "entry_0_2", "mid_2_5", "senior_5_plus", "any"]),
  minExperienceYears: z.number().finite().nullable().default(null),
  maxExperienceYears: z.number().finite().nullable().default(null),
  graduationBatches: z.array(z.number().int()).nullable().default(null),
  compensation: z.object({
    kind: z.enum(["salary_range", "stipend_range", "pay_scale", "unpaid", "undisclosed"]),
    currency: z.literal("INR").default("INR"),
    minAmount: z.number().finite().nullable().default(null),
    maxAmount: z.number().finite().nullable().default(null),
    period: z.enum(["annual", "monthly", "hourly"]).nullable().default(null),
    notes: z.string().nullable().optional(),
  }),
  applicationDeadline: z.string().nullable().default(null),
  lastVerifiedAt: z.string().default(""),
  sourceCount: z.number().int().min(0).default(0),
  status: z.enum(OPPORTUNITY_STATUSES).optional(),
  savedAt: z.string().default(""),
});

/**
 * Public search filters ONLY — intentionally excludes private candidate fields
 * (college, academic score, backlog status, resume text) so saved search URLs
 * remain safe to share.
 */
export const savedSearchCriteriaSchema = z.object({
  q: z.string().trim().max(160).default(""),
  company: z.string().trim().max(160).default(""),
  location: z.array(z.string().trim().max(100)).max(10).default([]),
  state: z.array(z.string().trim().max(100)).max(10).default([]),
  workMode: z.array(z.enum(WORK_MODES)).max(3).default([]),
  experience: z.union([z.enum(EXPERIENCE_FILTER_OPTIONS), z.literal("")]).default(""),
  employmentType: z.array(z.enum(EMPLOYMENT_TYPES)).max(10).default([]),
  education: z.string().trim().max(120).default(""),
  batch: z.number().int().min(2015).max(2035).nullable().default(null),
  skills: z.array(z.string().trim().max(60)).max(15).default([]),
  ctcMin: z.number().finite().min(0).max(500).nullable().default(null),
  ctcMax: z.number().finite().min(0).max(500).nullable().default(null),
  category: z.string().trim().max(120).default(""),
  source: z.array(z.string().trim().max(100)).max(10).default([]),
  sort: z.enum(SORT_OPTIONS).default("relevance"),
});

export type SavedSearchCriteria = z.infer<typeof savedSearchCriteriaSchema>;

export const savedSearchRecordSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().trim().min(1).max(100),
  criteria: savedSearchCriteriaSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  lastRunAt: z.string().nullable().default(null),
});

export type SavedSearchRecord = z.infer<typeof savedSearchRecordSchema>;

export const recentlyViewedEntrySchema = z.object({
  id: z.string().min(1).max(160),
  slug: z.string().min(1).max(240),
  title: z.string().min(1).max(240),
  companyName: z.string().min(1).max(200),
  companySlug: z.string().min(1).max(200),
  companyLogoUrl: z.string().nullable().optional(),
  locationText: z.string().max(240).default("Not specified"),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  workMode: z.enum(WORK_MODES),
  status: z.enum(OPPORTUNITY_STATUSES).default("published"),
  applicationDeadline: z.string().nullable().default(null),
  lastVerifiedAt: z.string().default(""),
  viewedAt: z.string(),
});

export type RecentlyViewedEntry = z.infer<typeof recentlyViewedEntrySchema>;

export const followedCompanyRecordSchema = z.object({
  id: z.string().min(1).max(160),
  slug: z.string().min(1).max(200),
  name: z.string().min(1).max(200),
  industry: z.string().max(160).default(""),
  sector: z.enum(SECTOR_TYPES).default("private"),
  logoUrl: z.string().nullable().optional(),
  headquartersCity: z.string().max(120).default(""),
  headquartersState: z.string().max(120).default(""),
  followedAt: z.string(),
});

export type FollowedCompanyRecord = z.infer<typeof followedCompanyRecordSchema>;

function safeParseArray<T>(
  raw: string | null | undefined,
  schema: z.ZodType<T>,
  limit: number
): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: T[] = [];
    for (const item of parsed) {
      const validated = schema.safeParse(item);
      if (validated.success) {
        out.push(validated.data);
        if (out.length >= limit) break;
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function parseStoredSavedOpportunities(
  raw: string | null | undefined
): SavedOpportunitySnapshot[] {
  return safeParseArray(raw, savedOpportunitySchema, 200) as SavedOpportunitySnapshot[];
}

export function parseStoredSavedSearches(
  raw: string | null | undefined
): SavedSearchRecord[] {
  return safeParseArray(raw, savedSearchRecordSchema, MAX_SAVED_SEARCHES);
}

export function parseStoredRecentlyViewed(
  raw: string | null | undefined
): RecentlyViewedEntry[] {
  return safeParseArray(raw, recentlyViewedEntrySchema, MAX_RECENTLY_VIEWED);
}

export function parseStoredFollowedCompanies(
  raw: string | null | undefined
): FollowedCompanyRecord[] {
  return safeParseArray(raw, followedCompanyRecordSchema, MAX_FOLLOWED_COMPANIES);
}

export function sortSavedByRecent(
  items: SavedOpportunitySnapshot[]
): SavedOpportunitySnapshot[] {
  return [...items].sort((a, b) => {
    const ta = new Date(a.savedAt || 0).getTime();
    const tb = new Date(b.savedAt || 0).getTime();
    return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
  });
}

export function upsertRecentlyViewed(
  existing: RecentlyViewedEntry[],
  entry: RecentlyViewedEntry,
  maxItems: number = MAX_RECENTLY_VIEWED
): RecentlyViewedEntry[] {
  const deduped = existing.filter((item) => item.id !== entry.id);
  return [entry, ...deduped].slice(0, Math.max(1, maxItems));
}

export function upsertFollowedCompany(
  existing: FollowedCompanyRecord[],
  record: FollowedCompanyRecord,
  maxItems: number = MAX_FOLLOWED_COMPANIES
): FollowedCompanyRecord[] {
  const deduped = existing.filter((c) => c.id !== record.id && c.slug !== record.slug);
  return [record, ...deduped].slice(0, Math.max(1, maxItems));
}

export function createEmptySavedSearchCriteria(): SavedSearchCriteria {
  return {
    q: "",
    company: "",
    location: [],
    state: [],
    workMode: [],
    experience: "",
    employmentType: [],
    education: "",
    batch: null,
    skills: [],
    ctcMin: null,
    ctcMax: null,
    category: "",
    source: [],
    sort: "relevance",
  };
}

export function criteriaFromOpportunityQuery(
  query: OpportunityQuery
): SavedSearchCriteria {
  const validExp = (EXPERIENCE_FILTER_OPTIONS as readonly string[]).includes(
    query.experience
  )
    ? (query.experience as ExperienceFilterOption | "")
    : "";
  const validSort = (SORT_OPTIONS as readonly string[]).includes(query.sort)
    ? (query.sort as SortOption)
    : "relevance";

  return {
    q: query.q.trim(),
    company: "",
    location: query.locations,
    state: query.states,
    workMode: query.workModes,
    experience: validExp,
    employmentType: query.employmentTypes,
    education: query.education[0] ?? "",
    batch: query.batches[0] ?? null,
    skills: [],
    ctcMin: query.ctcMinLpa,
    ctcMax: query.ctcMaxLpa,
    category: query.category,
    source: query.sources,
    sort: validSort,
  };
}

/**
 * Generates a shareable /jobs URL strictly from public search criteria.
 * Never includes private candidate profile fields.
 */
export function buildSavedSearchUrl(
  criteria: SavedSearchCriteria,
  basePath: string = "/jobs"
): string {
  const params = new URLSearchParams();
  // Fold company/skills into `q` so URL links match `/api/engagement/hydrate` search counts
  // and `parseOpportunityQuery` (which searches company & skills via `q`).
  const combinedQ = [criteria.q, criteria.company, ...criteria.skills]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ")
    .slice(0, 160);
  if (combinedQ) params.set("q", combinedQ);
  if (criteria.location.length > 0) params.set("location", criteria.location.join(","));
  if (criteria.state.length > 0) params.set("state", criteria.state.join(","));
  if (criteria.workMode.length > 0) params.set("workMode", criteria.workMode.join(","));
  if (criteria.experience) params.set("experience", criteria.experience);
  if (criteria.employmentType.length > 0) {
    params.set("employmentType", criteria.employmentType.join(","));
  }
  if (criteria.education) params.set("education", criteria.education);
  if (criteria.batch !== null) params.set("batch", String(criteria.batch));
  if (criteria.ctcMin !== null) params.set("ctcMin", String(criteria.ctcMin));
  if (criteria.ctcMax !== null) params.set("ctcMax", String(criteria.ctcMax));
  if (criteria.category) params.set("category", criteria.category);
  if (criteria.source.length > 0) params.set("source", criteria.source.join(","));
  if (criteria.sort && criteria.sort !== "relevance") params.set("sort", criteria.sort);

  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function summarizeSavedSearchCriteria(criteria: SavedSearchCriteria): string[] {
  const tags: string[] = [];
  if (criteria.q) tags.push(`"${criteria.q}"`);
  if (criteria.company) tags.push(`Company: ${criteria.company}`);
  if (criteria.location.length > 0) tags.push(criteria.location.join(", "));
  if (criteria.state.length > 0) tags.push(criteria.state.join(", "));
  if (criteria.workMode.length > 0) tags.push(criteria.workMode.join(" / ").replaceAll("_", "-"));
  if (criteria.experience) tags.push(criteria.experience.replaceAll("_", " "));
  if (criteria.employmentType.length > 0) {
    tags.push(criteria.employmentType.map((t) => t.replaceAll("_", " ")).join(", "));
  }
  if (criteria.education) tags.push(criteria.education);
  if (criteria.batch) tags.push(`Batch ${criteria.batch}`);
  if (criteria.skills.length > 0) tags.push(criteria.skills.slice(0, 3).join(", "));
  if (criteria.ctcMin !== null || criteria.ctcMax !== null) {
    if (criteria.ctcMin !== null && criteria.ctcMax !== null) {
      tags.push(`₹${criteria.ctcMin}–${criteria.ctcMax} LPA`);
    } else if (criteria.ctcMin !== null) {
      tags.push(`₹${criteria.ctcMin}+ LPA`);
    } else {
      tags.push(`Up to ₹${criteria.ctcMax} LPA`);
    }
  }
  if (criteria.category) tags.push(criteria.category);
  if (criteria.source.length > 0) tags.push(`Source: ${criteria.source.join(", ")}`);
  return tags;
}

export type SnapshotAvailabilityState =
  | "open"
  | "closing_soon"
  | "closed"
  | "expired"
  | "deadline_passed";

export function evaluateSnapshotAvailability(
  status: OpportunityStatus | undefined,
  applicationDeadline: string | null | undefined,
  referenceNowMs?: number
): { state: SnapshotAvailabilityState; label: string; isInactive: boolean } {
  if (status === "closed" || status === "archived") {
    return {
      state: "closed",
      label: status === "archived" ? "Archived" : "Closed",
      isInactive: true,
    };
  }
  if (status === "expired") {
    return { state: "expired", label: "Expired", isInactive: true };
  }
  if (applicationDeadline) {
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(applicationDeadline.trim())
      ? `${applicationDeadline.trim()}T23:59:59+05:30`
      : applicationDeadline;
    const deadlineMs = new Date(normalized).getTime();
    if (!Number.isNaN(deadlineMs)) {
      const nowMs = referenceNowMs ?? Date.now();
      const diffDays = (deadlineMs - nowMs) / (1000 * 60 * 60 * 24);
      if (diffDays < 0) {
        return {
          state: "deadline_passed",
          label: "Deadline passed (re-check)",
          isInactive: true,
        };
      }
      if (diffDays <= 7) {
        return { state: "closing_soon", label: "Closing soon", isInactive: false };
      }
    }
  }
  return { state: "open", label: "Open (last checked)", isInactive: false };
}

export function formatFreshnessLabel(
  isoString: string | null | undefined,
  referenceNowMs?: number
): string {
  if (!isoString) return "Freshness unknown";
  const ts = new Date(isoString).getTime();
  if (Number.isNaN(ts)) return "Freshness unknown";
  const nowMs = referenceNowMs ?? Date.now();
  const diffDays = Math.floor((nowMs - ts) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "Checked today";
  if (diffDays === 1) return "Checked 1d ago";
  if (diffDays <= 14) return `Checked ${diffDays}d ago`;
  return `Re-check due (${diffDays}d old)`;
}
