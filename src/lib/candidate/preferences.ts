import { z } from "zod";
import type { EmploymentType, WorkMode } from "@/types/domain";
import { EMPLOYMENT_TYPES, WORK_MODES, type ExperienceFilterOption } from "@/lib/filters";

export const CANDIDATE_PREFS_STORAGE_KEY = "kaaryamatch.candidate_preferences.v1";

export const CANDIDATE_EXPERIENCE_LEVELS = [
  "fresher",
  "internship",
  "0_1",
  "1_2",
  "2_5",
  "5_plus",
] as const;

export type CandidateExperienceLevel = (typeof CANDIDATE_EXPERIENCE_LEVELS)[number];

export const candidateExperienceLabels: Record<CandidateExperienceLevel, string> = {
  fresher: "Fresher (0 yrs)",
  internship: "Internship experience",
  "0_1": "0–1 years",
  "1_2": "1–2 years",
  "2_5": "2–5 years",
  "5_plus": "5+ years",
};

export const candidatePreferencesSchema = z.object({
  // Education
  degree: z.string().trim().max(100).default(""),
  qualification: z.string().trim().max(120).default(""),
  college: z.string().trim().max(160).default(""),
  branch: z.string().trim().max(100).default(""),
  graduationYear: z.number().int().min(2015).max(2035).nullable().default(null),
  academicScore: z.number().finite().min(0).max(100).nullable().default(null),
  academicScale: z.enum(["percentage", "cgpa"]).default("percentage"),
  backlogStatus: z
    .enum(["none", "active", "prefer_not_to_say"])
    .default("prefer_not_to_say"),

  // Experience
  experienceLevel: z.enum(CANDIDATE_EXPERIENCE_LEVELS).nullable().default(null),

  // Skills
  technicalSkills: z.array(z.string().trim().min(1).max(60)).max(40).default([]),
  programmingLanguages: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  frameworks: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  tools: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  domainKnowledge: z.array(z.string().trim().min(1).max(60)).max(30).default([]),

  // Job preferences
  desiredRoles: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
  industries: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
  preferredCities: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
  preferredStates: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
  workModes: z.array(z.enum(WORK_MODES)).default([]),
  employmentTypes: z.array(z.enum(EMPLOYMENT_TYPES)).default([]),
  expectedCtcMinLpa: z.number().finite().min(0).max(500).nullable().default(null),
  expectedCtcMaxLpa: z.number().finite().min(0).max(500).nullable().default(null),

  updatedAt: z.string().nullable().default(null),
});

export type CandidatePreferences = z.infer<typeof candidatePreferencesSchema>;

export function createEmptyCandidatePreferences(): CandidatePreferences {
  return {
    degree: "",
    qualification: "",
    college: "",
    branch: "",
    graduationYear: null,
    academicScore: null,
    academicScale: "percentage",
    backlogStatus: "prefer_not_to_say",
    experienceLevel: null,
    technicalSkills: [],
    programmingLanguages: [],
    frameworks: [],
    tools: [],
    domainKnowledge: [],
    desiredRoles: [],
    industries: [],
    preferredCities: [],
    preferredStates: [],
    workModes: [],
    employmentTypes: [],
    expectedCtcMinLpa: null,
    expectedCtcMaxLpa: null,
    updatedAt: null,
  };
}

export function parseStoredCandidatePreferences(
  raw: string | null | undefined
): CandidatePreferences {
  if (!raw) return createEmptyCandidatePreferences();
  try {
    const parsedJson = JSON.parse(raw);
    const validated = candidatePreferencesSchema.safeParse(parsedJson);
    if (!validated.success) return createEmptyCandidatePreferences();
    return validated.data;
  } catch {
    return createEmptyCandidatePreferences();
  }
}

export function getAllCandidateSkills(prefs: CandidatePreferences): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of [
    prefs.technicalSkills,
    prefs.programmingLanguages,
    prefs.frameworks,
    prefs.tools,
    prefs.domainKnowledge,
  ]) {
    for (const item of list) {
      const cleaned = item.trim();
      const key = cleaned.toLowerCase();
      if (cleaned && !seen.has(key)) {
        seen.add(key);
        out.push(cleaned);
      }
    }
  }
  return out;
}

export function hasConfiguredPreferences(prefs: CandidatePreferences): boolean {
  return Boolean(
    prefs.degree ||
      prefs.qualification ||
      prefs.branch ||
      prefs.graduationYear !== null ||
      prefs.academicScore !== null ||
      prefs.experienceLevel !== null ||
      getAllCandidateSkills(prefs).length > 0 ||
      prefs.desiredRoles.length > 0 ||
      prefs.industries.length > 0 ||
      prefs.preferredCities.length > 0 ||
      prefs.preferredStates.length > 0 ||
      prefs.workModes.length > 0 ||
      prefs.employmentTypes.length > 0 ||
      prefs.expectedCtcMinLpa !== null ||
      prefs.expectedCtcMaxLpa !== null
  );
}

export function experienceLevelToFilterOption(
  level: CandidateExperienceLevel | null
): ExperienceFilterOption | "" {
  switch (level) {
    case "fresher":
      return "fresher";
    case "internship":
      return "internship";
    case "0_1":
      return "entry_0_1";
    case "1_2":
      return "entry_1_2";
    case "2_5":
      return "mid_2_5";
    case "5_plus":
      return "senior_5_plus";
    default:
      return "";
  }
}

export function experienceLevelRangeYears(level: CandidateExperienceLevel): {
  min: number;
  max: number;
} {
  switch (level) {
    case "fresher":
      return { min: 0, max: 0 };
    case "internship":
      return { min: 0, max: 1 };
    case "0_1":
      return { min: 0, max: 1 };
    case "1_2":
      return { min: 1, max: 2 };
    case "2_5":
      return { min: 2, max: 5 };
    case "5_plus":
      return { min: 5, max: 30 };
  }
}

/**
 * Converts NON-PRIVATE structured preferences into URL-shareable /jobs query params.
 * Intentionally excludes college, academic score, backlog status, and resume text
 * so private candidate attributes are never leaked into URLs or server logs.
 */
export function preferencesToSearchParams(
  prefs: CandidatePreferences,
  locationSlugByCity?: Map<string, string>
): URLSearchParams {
  const params = new URLSearchParams();
  if (prefs.graduationYear) params.set("batch", String(prefs.graduationYear));
  if (prefs.degree) params.set("education", prefs.degree);
  if (prefs.branch) params.set("branch", prefs.branch);
  const exp = experienceLevelToFilterOption(prefs.experienceLevel);
  if (exp) params.set("experience", exp);
  if (prefs.workModes.length > 0) params.set("workMode", prefs.workModes.join(","));
  if (prefs.employmentTypes.length > 0) {
    params.set("employmentType", prefs.employmentTypes.join(","));
  }
  if (prefs.preferredStates.length > 0) {
    params.set("state", prefs.preferredStates.join(","));
  }
  if (prefs.preferredCities.length > 0 && locationSlugByCity) {
    const slugs = prefs.preferredCities
      .map((city) => locationSlugByCity.get(city.trim().toLowerCase()))
      .filter((s): s is string => Boolean(s));
    if (slugs.length > 0) params.set("location", slugs.join(","));
  }
  if (prefs.expectedCtcMinLpa !== null) {
    params.set("ctcMin", String(prefs.expectedCtcMinLpa));
  }
  if (prefs.expectedCtcMaxLpa !== null) {
    params.set("ctcMax", String(prefs.expectedCtcMaxLpa));
  }
  return params;
}

export function splitTagList(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split(/[,\n]+/)
        .map((item) => item.trim())
        .filter(Boolean)
    )
  );
}

export type PersonalizedMode =
  | "all"
  | "matching"
  | "likely_eligible"
  | "potential_match"
  | "recent_matching"
  | "deadlines_matching";

export const PERSONALIZED_MODES: readonly {
  id: PersonalizedMode;
  label: string;
}[] = [
  { id: "all", label: "All jobs" },
  { id: "matching", label: "Matches my profile" },
  { id: "likely_eligible", label: "Likely eligible" },
  { id: "potential_match", label: "Potential matches" },
  { id: "recent_matching", label: "Recently added" },
  { id: "deadlines_matching", label: "Upcoming deadlines" },
] as const;

export const ALLOWED_WORK_MODES: readonly WorkMode[] = WORK_MODES;
export const ALLOWED_EMPLOYMENT_TYPES: readonly EmploymentType[] = EMPLOYMENT_TYPES;
