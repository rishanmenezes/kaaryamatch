import { z } from "zod";
import type { EmploymentType, ExperienceBand, WorkMode } from "@/types/domain";

export const SORT_OPTIONS = [
  "relevance",
  "recent",
  "verified",
  "deadline",
  "compensation_high",
] as const;

export type SortOption = (typeof SORT_OPTIONS)[number];

export const EXPERIENCE_FILTER_OPTIONS = [
  "internship",
  "fresher",
  "entry_0_1",
  "entry_1_2",
  "entry_0_2",
  "mid_2_5",
  "senior_5_plus",
  "any",
] as const;

export type ExperienceFilterOption = (typeof EXPERIENCE_FILTER_OPTIONS)[number];

export const COMPENSATION_BANDS = [
  "any",
  "disclosed_only",
  "undisclosed_only",
  "paid_internship",
  "monthly_salary",
  "under_4_lpa",
  "4_to_8_lpa",
  "8_to_15_lpa",
  "above_15_lpa",
] as const;

export type CompensationBand = (typeof COMPENSATION_BANDS)[number];

export const POSTED_WITHIN_OPTIONS = ["", "24h", "3d", "7d", "30d"] as const;
export type PostedWithinOption = (typeof POSTED_WITHIN_OPTIONS)[number];

export const EMPLOYMENT_TYPES = [
  "full_time",
  "part_time",
  "contract",
  "internship",
  "apprenticeship",
  "off_campus",
  "campus_drive",
  "walk_in",
  "graduate_trainee",
  "government",
] as const satisfies readonly EmploymentType[];

export const EXPERIENCE_BANDS = [
  "fresher",
  "entry_0_2",
  "mid_2_5",
  "senior_5_plus",
  "any",
] as const satisfies readonly ExperienceBand[];

export const WORK_MODES = [
  "remote",
  "hybrid",
  "on_site",
] as const satisfies readonly WorkMode[];

export const EDUCATION_FILTER_OPTIONS = [
  "B.E. / B.Tech",
  "B.Sc / BCA",
  "B.Com / BBA",
  "MBA / PGDM",
  "Diploma",
  "M.Sc / M.Pharm",
  "B.Pharm",
  "Any Graduate",
] as const;

export const BRANCH_FILTER_OPTIONS = [
  "CSE",
  "IT",
  "ECE",
  "EEE",
  "Mechanical",
  "Civil",
  "Electrical",
  "Chemical",
  "Commerce / Finance",
  "Pharmacy",
  "Any Branch",
] as const;

export const GRADUATION_BATCH_OPTIONS = [2024, 2025, 2026, 2027, 2028] as const;

export const sortOptionLabels: Record<SortOption, string> = {
  relevance: "Best relevance",
  recent: "Newest first",
  verified: "Recently verified",
  deadline: "Deadline soonest",
  compensation_high: "Compensation: high to low",
};

export const experienceFilterLabels: Record<ExperienceFilterOption, string> = {
  internship: "Internship",
  fresher: "Fresher",
  entry_0_1: "0–1 years",
  entry_1_2: "1–2 years",
  entry_0_2: "0–2 years",
  mid_2_5: "2–5 years",
  senior_5_plus: "5+ years",
  any: "Any experience",
};

export const compensationBandLabels: Record<CompensationBand, string> = {
  any: "Any compensation",
  disclosed_only: "Disclosed only",
  undisclosed_only: "Undisclosed compensation",
  paid_internship: "Paid internships / stipends",
  monthly_salary: "Monthly salary / stipend",
  under_4_lpa: "Up to ₹4 LPA",
  "4_to_8_lpa": "₹4–8 LPA",
  "8_to_15_lpa": "₹8–15 LPA",
  above_15_lpa: "₹15 LPA+",
};

export const postedWithinLabels: Record<Exclude<PostedWithinOption, "">, string> = {
  "24h": "Last 24 hours",
  "3d": "Last 3 days",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
};

export interface OpportunityQuery {
  q: string;
  locations: string[];
  states: string[];
  sources: string[];
  employmentTypes: EmploymentType[];
  experience: ExperienceFilterOption | "";
  workModes: WorkMode[];
  compensation: CompensationBand;
  ctcMinLpa: number | null;
  ctcMaxLpa: number | null;
  batches: number[];
  education: string[];
  branches: string[];
  hasAcademicCriteria: boolean;
  category: string;
  postedWithin: PostedWithinOption;
  sort: SortOption;
  page: number;
  pageSize: number;
}

const rawParamToArray = (value: string | string[] | undefined): string[] => {
  if (!value) return [];
  const raw = Array.isArray(value) ? value : [value];
  return Array.from(
    new Set(
      raw
        .flatMap((entry) => entry.split(","))
        .map((entry) => entry.trim())
        .filter(Boolean)
    )
  );
};

const rawParamToString = (value: string | string[] | undefined): string => {
  if (!value) return "";
  return (Array.isArray(value) ? value[0] ?? "" : value).trim();
};

const parseOptionalNonNegativeNumber = (
  value: string | string[] | undefined
): number | null => {
  const raw = rawParamToString(value);
  if (!raw) return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 500) return null;
  return Math.round(num * 100) / 100;
};

const employmentTypeSchema = z.enum(EMPLOYMENT_TYPES);
const experienceFilterSchema = z.enum(EXPERIENCE_FILTER_OPTIONS);
const workModeSchema = z.enum(WORK_MODES);
const compensationSchema = z.enum(COMPENSATION_BANDS);
const sortSchema = z.enum(SORT_OPTIONS);
const postedWithinSchema = z.enum(["24h", "3d", "7d", "30d"]);

export type RawSearchParams = Record<string, string | string[] | undefined>;

export function parseOpportunityQuery(
  searchParams: RawSearchParams,
  defaults?: {
    employmentTypes?: EmploymentType[];
    lockedEmploymentTypes?: EmploymentType[];
    pageSize?: number;
  }
): OpportunityQuery {
  const q = rawParamToString(searchParams.q).slice(0, 160);
  const locations = rawParamToArray(searchParams.location);
  const states = rawParamToArray(searchParams.state);
  const sources = rawParamToArray(searchParams.source);

  const parsedTypes = rawParamToArray(searchParams.employmentType)
    .map((v) => employmentTypeSchema.safeParse(v))
    .filter((r) => r.success)
    .map((r) => r.data);

  const employmentTypes =
    defaults?.lockedEmploymentTypes && defaults.lockedEmploymentTypes.length > 0
      ? defaults.lockedEmploymentTypes
      : parsedTypes.length > 0
        ? parsedTypes
        : (defaults?.employmentTypes ?? []);

  const parsedExp = experienceFilterSchema.safeParse(
    rawParamToString(searchParams.experience)
  );
  const experience = parsedExp.success ? parsedExp.data : "";

  const workModes = rawParamToArray(searchParams.workMode)
    .map((v) => workModeSchema.safeParse(v))
    .filter((r) => r.success)
    .map((r) => r.data);

  const parsedComp = compensationSchema.safeParse(
    rawParamToString(searchParams.compensation)
  );
  const compensation = parsedComp.success ? parsedComp.data : "any";

  let ctcMinLpa = parseOptionalNonNegativeNumber(searchParams.ctcMin);
  let ctcMaxLpa = parseOptionalNonNegativeNumber(searchParams.ctcMax);
  if (ctcMinLpa !== null && ctcMaxLpa !== null && ctcMinLpa > ctcMaxLpa) {
    const tmp = ctcMinLpa;
    ctcMinLpa = ctcMaxLpa;
    ctcMaxLpa = tmp;
  }

  const batches = rawParamToArray(searchParams.batch)
    .map((v) => Number.parseInt(v, 10))
    .filter((n) => Number.isInteger(n) && n >= 2018 && n <= 2035);

  const education = rawParamToArray(searchParams.education);
  const branches = rawParamToArray(searchParams.branch);
  const hasAcademicCriteria =
    rawParamToString(searchParams.academicCriteria).toLowerCase() === "disclosed";
  const category = rawParamToString(searchParams.category);

  const parsedPosted = postedWithinSchema.safeParse(
    rawParamToString(searchParams.postedWithin)
  );
  const postedWithin: PostedWithinOption = parsedPosted.success
    ? parsedPosted.data
    : "";

  const parsedSort = sortSchema.safeParse(rawParamToString(searchParams.sort));
  // Smart default: rank by relevance when a search query is present, else newest first.
  const sort: SortOption = parsedSort.success
    ? parsedSort.data
    : q
      ? "relevance"
      : "recent";

  const parsedPage = Number.parseInt(rawParamToString(searchParams.page), 10);
  const page =
    Number.isInteger(parsedPage) && parsedPage >= 1
      ? Math.min(1000, parsedPage)
      : 1;

  return {
    q,
    locations,
    states,
    sources,
    employmentTypes,
    experience,
    workModes,
    compensation,
    ctcMinLpa,
    ctcMaxLpa,
    batches,
    education,
    branches,
    hasAcademicCriteria,
    category,
    postedWithin,
    sort,
    page,
    pageSize: defaults?.pageSize ?? 8,
  };
}

export function buildOpportunitySearchParams(
  query: Partial<OpportunityQuery>,
  lockedEmploymentTypes?: EmploymentType[]
): URLSearchParams {
  const params = new URLSearchParams();
  const qTrimmed = query.q?.trim() ?? "";

  if (qTrimmed) params.set("q", qTrimmed);
  if (query.locations && query.locations.length > 0) {
    params.set("location", query.locations.join(","));
  }
  if (query.states && query.states.length > 0) {
    params.set("state", query.states.join(","));
  }
  if (query.sources && query.sources.length > 0) {
    params.set("source", query.sources.join(","));
  }
  if (
    !lockedEmploymentTypes &&
    query.employmentTypes &&
    query.employmentTypes.length > 0
  ) {
    params.set("employmentType", query.employmentTypes.join(","));
  }
  if (query.experience) params.set("experience", query.experience);
  if (query.workModes && query.workModes.length > 0) {
    params.set("workMode", query.workModes.join(","));
  }
  if (query.compensation && query.compensation !== "any") {
    params.set("compensation", query.compensation);
  }
  if (query.ctcMinLpa !== null && query.ctcMinLpa !== undefined) {
    params.set("ctcMin", String(query.ctcMinLpa));
  }
  if (query.ctcMaxLpa !== null && query.ctcMaxLpa !== undefined) {
    params.set("ctcMax", String(query.ctcMaxLpa));
  }
  if (query.batches && query.batches.length > 0) {
    params.set("batch", query.batches.join(","));
  }
  if (query.education && query.education.length > 0) {
    params.set("education", query.education.join(","));
  }
  if (query.branches && query.branches.length > 0) {
    params.set("branch", query.branches.join(","));
  }
  if (query.hasAcademicCriteria) {
    params.set("academicCriteria", "disclosed");
  }
  if (query.category) params.set("category", query.category);
  if (query.postedWithin) params.set("postedWithin", query.postedWithin);

  const defaultSort: SortOption = qTrimmed ? "relevance" : "recent";
  if (query.sort && query.sort !== defaultSort) {
    params.set("sort", query.sort);
  }
  if (query.page && query.page > 1) params.set("page", String(query.page));

  return params;
}

export function countActiveFilters(
  query: OpportunityQuery,
  hasLockedEmploymentType: boolean
): number {
  let count = 0;
  if (query.locations.length > 0) count += query.locations.length;
  if (query.states.length > 0) count += query.states.length;
  if (query.sources.length > 0) count += query.sources.length;
  if (!hasLockedEmploymentType && query.employmentTypes.length > 0) {
    count += query.employmentTypes.length;
  }
  if (query.experience) count += 1;
  if (query.workModes.length > 0) count += query.workModes.length;
  if (query.compensation !== "any") count += 1;
  if (query.ctcMinLpa !== null || query.ctcMaxLpa !== null) count += 1;
  if (query.batches.length > 0) count += query.batches.length;
  if (query.education.length > 0) count += query.education.length;
  if (query.branches.length > 0) count += query.branches.length;
  if (query.hasAcademicCriteria) count += 1;
  if (query.category) count += 1;
  if (query.postedWithin) count += 1;
  return count;
}

export function createEmptyOpportunityQuery(
  pageSize = 8,
  lockedEmploymentTypes?: EmploymentType[]
): OpportunityQuery {
  return {
    q: "",
    locations: [],
    states: [],
    sources: [],
    employmentTypes: lockedEmploymentTypes ?? [],
    experience: "",
    workModes: [],
    compensation: "any",
    ctcMinLpa: null,
    ctcMaxLpa: null,
    batches: [],
    education: [],
    branches: [],
    hasAcademicCriteria: false,
    category: "",
    postedWithin: "",
    sort: "recent",
    page: 1,
    pageSize,
  };
}
