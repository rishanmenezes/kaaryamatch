import type {
  Compensation,
  EmploymentType,
  ExperienceBand,
  Location,
  OpportunityCardView,
  OpportunityDetailView,
  Skill,
  WorkMode,
} from "@/types/domain";
import {
  candidateExperienceLabels,
  experienceLevelRangeYears,
  getAllCandidateSkills,
  type CandidatePreferences,
} from "@/lib/candidate/preferences";
import {
  employmentTypeLabels,
  formatBatches,
  workModeLabels,
} from "@/lib/formatters";

export type EligibilityOutcome =
  | "likely_eligible"
  | "potential_match"
  | "does_not_match";

export type CheckResultStatus =
  | "satisfied"
  | "not_satisfied"
  | "needs_confirmation"
  | "not_disclosed";

export interface RequirementCheckItem {
  field:
    | "education"
    | "branch"
    | "graduation_batch"
    | "experience"
    | "academic_criteria"
    | "backlog_policy"
    | "required_skills";
  label: string;
  status: CheckResultStatus;
  detail: string;
  isMandatory: true;
}

export interface PreferenceRelevanceItem {
  field:
    | "location"
    | "work_mode"
    | "employment_type"
    | "compensation"
    | "role_industry"
    | "preferred_skills";
  label: string;
  status: "matched" | "partial" | "not_matched" | "not_disclosed";
  detail: string;
  isMandatory: false;
}

export interface SkillsGapReport {
  matchingRequired: string[];
  missingRequired: string[];
  matchingPreferred: string[];
  missingPreferred: string[];
  learningPriority: Array<{
    skill: string;
    priority: "high" | "medium";
    reason: string;
  }>;
}

export interface OpportunityMatchEvaluation {
  eligibilityStatus: EligibilityOutcome;
  eligibilityLabel: string;
  eligibilityDescription: string;
  checks: RequirementCheckItem[];
  preferenceRelevance: PreferenceRelevanceItem[];
  skillsGap: SkillsGapReport;
  summaryPoints: string[];
  unavailableInfo: string[];
  /**
   * Internal deterministic ordering key for sorting personalized views only.
   * Never presented to candidates as an AI score or probability of selection.
   */
  internalRank: number;
}

export interface MatchableOpportunityInput {
  title: string;
  industry: string | null;
  categoryName: string | null;
  locations: Location[];
  workMode: WorkMode;
  employmentType: EmploymentType;
  experienceBand: ExperienceBand;
  minExperienceYears: number | null;
  maxExperienceYears: number | null;
  education: string[] | null;
  acceptedBranches: string[] | null;
  graduationBatches: number[] | null;
  academicRequirements: string | null;
  backlogPolicy: string | null;
  compensation: Compensation;
  requiredSkills: Skill[];
  preferredSkills: Skill[];
}

export function cardViewToMatchInput(
  card: OpportunityCardView
): MatchableOpportunityInput {
  return {
    title: card.title,
    industry: card.company.industry,
    categoryName: card.category?.name ?? null,
    locations: card.locations,
    workMode: card.workMode,
    employmentType: card.employmentType,
    experienceBand: card.experienceBand,
    minExperienceYears: card.minExperienceYears,
    maxExperienceYears: card.maxExperienceYears,
    education: card.education ?? null,
    acceptedBranches: card.acceptedBranches ?? null,
    graduationBatches: card.graduationBatches,
    academicRequirements: card.academicRequirements ?? null,
    backlogPolicy: card.backlogPolicy ?? null,
    compensation: card.compensation,
    requiredSkills: card.requiredSkills,
    preferredSkills: card.preferredSkills ?? [],
  };
}

export function detailViewToMatchInput(
  detail: OpportunityDetailView
): MatchableOpportunityInput {
  return {
    title: detail.opportunity.title,
    industry: detail.company.industry,
    categoryName: detail.category?.name ?? null,
    locations: detail.locations,
    workMode: detail.opportunity.workMode,
    employmentType: detail.opportunity.employmentType,
    experienceBand: detail.opportunity.experienceBand,
    minExperienceYears: detail.opportunity.minExperienceYears,
    maxExperienceYears: detail.opportunity.maxExperienceYears,
    education: detail.opportunity.education,
    acceptedBranches: detail.opportunity.acceptedBranches ?? null,
    graduationBatches: detail.opportunity.graduationBatches,
    academicRequirements: detail.opportunity.academicRequirements ?? null,
    backlogPolicy: detail.opportunity.backlogPolicy ?? null,
    compensation: detail.opportunity.compensation,
    requiredSkills: detail.requiredSkills,
    preferredSkills: detail.preferredSkills,
  };
}

function norm(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#.]/g, " ").replace(/\s+/g, " ").trim();
}

const DEGREE_SYNONYM_GROUPS: string[][] = [
  ["b tech", "b.tech", "b e", "b.e", "bachelor of technology", "bachelor of engineering", "be", "btech"],
  ["m tech", "m.tech", "m e", "m.e", "master of technology", "master of engineering", "me", "mtech"],
  ["bca", "bachelor of computer applications"],
  ["mca", "master of computer applications"],
  ["b sc", "b.sc", "bsc", "bachelor of science"],
  ["m sc", "m.sc", "msc", "master of science"],
  ["b com", "b.com", "bcom", "bachelor of commerce"],
  ["bba", "bachelor of business administration"],
  ["mba", "pgdm", "master of business administration"],
  ["b pharm", "b.pharm", "bpharm", "bachelor of pharmacy"],
  ["m pharm", "m.pharm", "mpharm"],
  ["diploma", "polytechnic"],
];

const BRANCH_SYNONYM_GROUPS: string[][] = [
  ["cse", "cs", "computer science", "computer engineering", "computer science and engineering"],
  ["it", "information technology"],
  ["ece", "electronics and communication", "electronics communication", "etc"],
  ["eee", "electrical and electronics"],
  ["ee", "electrical", "electrical engineering"],
  ["me", "mech", "mechanical", "mechanical engineering"],
  ["ce", "civil", "civil engineering"],
  ["chemical", "chemical engineering"],
  ["commerce", "finance", "accounting", "banking"],
  ["pharmacy", "pharma", "pharmaceutical"],
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWordMatch(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  const re = new RegExp(`(?<![a-z0-9])${escapeRegExp(needle)}(?![a-z0-9])`, "i");
  return re.test(haystack);
}

const AMBIGUOUS_SHORT_ALIASES = new Set(["be", "me", "it", "etc", "ee", "ce", "cs"]);

function matchesTerm(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  if (AMBIGUOUS_SHORT_ALIASES.has(needle)) {
    // Require exact standalone value or slash/comma-delimited token, not prose words like "will be" / "if it".
    return (
      haystack === needle ||
      haystack.split(/[/,;]+/).some((part) => part.trim() === needle)
    );
  }
  return hasWordMatch(haystack, needle);
}

function expandSynonyms(value: string, groups: string[][]): Set<string> {
  const n = norm(value);
  const terms = new Set([n]);
  for (const group of groups) {
    if (group.some((alias) => matchesTerm(n, norm(alias)))) {
      for (const alias of group) terms.add(norm(alias));
    }
  }
  return terms;
}

function checkDegreeMatch(candidateDegree: string, requiredList: string[]): boolean {
  const joined = norm(requiredList.join(" "));
  if (/\bany graduate\b|\bany degree\b|\ball graduates\b|\bany discipline\b/.test(joined)) {
    return true;
  }
  const candidateTerms = expandSynonyms(candidateDegree, DEGREE_SYNONYM_GROUPS);
  const candNorm = norm(candidateDegree);
  const isCandBachelor =
    candidateTerms.has("b tech") ||
    candidateTerms.has("b sc") ||
    candidateTerms.has("bca") ||
    candidateTerms.has("b com") ||
    candidateTerms.has("bba") ||
    candidateTerms.has("b pharm") ||
    /\bbachelor\b|\bundergraduate\b|\bb\.?\s*a\b|\bllb\b|\bb\.?\s*des\b/.test(candNorm);
  const isCandMaster =
    candidateTerms.has("m tech") ||
    candidateTerms.has("m sc") ||
    candidateTerms.has("mca") ||
    candidateTerms.has("mba") ||
    candidateTerms.has("m pharm") ||
    /\bmaster\b|\bpostgraduate\b|\bm\.?\s*a\b|\bllm\b|\bm\.?\s*des\b/.test(candNorm);
  const isCandPhd = /\bph\.?\s*d\b|\bdoctorate\b/.test(candNorm);

  return requiredList.some((req) => {
    const reqNorm = norm(req);
    if (isCandBachelor && /^(?:bachelor(?:\s+s|s)?(?:\s+degree)?|undergraduate(?:\s+degree)?)$/.test(reqNorm)) {
      return true;
    }
    if (isCandMaster && /^(?:master(?:\s+s|s)?(?:\s+degree)?|postgraduate(?:\s+degree)?|graduate\s+degree)$/.test(reqNorm)) {
      return true;
    }
    if (isCandPhd && /^(?:ph\.?\s*d|doctorate)(?:\s+degree)?$/.test(reqNorm)) {
      return true;
    }
    return Array.from(candidateTerms).some(
      (term) => term.length >= 2 && (matchesTerm(reqNorm, term) || matchesTerm(term, reqNorm))
    );
  });
}

function checkBranchMatch(
  candidateBranch: string,
  acceptedBranches: string[]
): "satisfied" | "needs_confirmation" | "not_satisfied" {
  const joined = norm(acceptedBranches.join(" "));
  if (/\bany branch\b|\ball branches\b|\bany stream\b|\ball disciplines\b/.test(joined)) {
    return "satisfied";
  }
  const candidateTerms = expandSynonyms(candidateBranch, BRANCH_SYNONYM_GROUPS);
  const exactOrSynonym = acceptedBranches.some((req) => {
    const reqNorm = norm(req);
    return Array.from(candidateTerms).some(
      (term) => term.length >= 2 && (matchesTerm(reqNorm, term) || matchesTerm(term, reqNorm))
    );
  });
  if (exactOrSynonym) {
    return "satisfied";
  }
  if (
    /\brelated\b|\bequivalent\b|\bcircuital\b|\bstem\b/.test(joined)
  ) {
    return "needs_confirmation";
  }
  return "not_satisfied";
}

function parseMinPercentOrCgpa(text: string): { percentage: number | null; cgpa: number | null } {
  const pctValues = Array.from(text.matchAll(/(\d{2}(?:\.\d+)?)\s*%/g))
    .map((m) => Number(m[1]))
    .filter((n) => Number.isFinite(n) && n >= 35 && n <= 100);
  const cgpaSuffixValues = Array.from(
    text.matchAll(/\b(10(?:\.0+)?|\d(?:\.\d+)?)\s*(?:\+)?\s*(?:cgpa|gpa|\/\s*10)\b/gi)
  ).map((m) => Number(m[1]));
  const cgpaPrefixValues = Array.from(
    text.matchAll(/\b(?:cgpa|gpa)\s*(?:of|:|>=|≥|min\.?|minimum)?\s*(10(?:\.0+)?|\d(?:\.\d+)?)\b/gi)
  ).map((m) => Number(m[1]));
  const cgpaValues = [...cgpaSuffixValues, ...cgpaPrefixValues].filter(
    (n) => Number.isFinite(n) && n >= 4 && n <= 10
  );
  return {
    percentage: pctValues.length > 0 ? Math.max(...pctValues) : null,
    cgpa: cgpaValues.length > 0 ? Math.max(...cgpaValues) : null,
  };
}

function hasSkillWordMatch(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  // Guard +, #, and _ so "c" never matches "c++" or "c#".
  const re = new RegExp(
    `(?<![a-z0-9_+#])${escapeRegExp(needle)}(?![a-z0-9_+#])`,
    "i"
  );
  return re.test(haystack);
}

function parseSkillRequirement(jobSkillName: string): {
  isOrGroup: boolean;
  options: string[];
} {
  const orMatch = jobSkillName
    .trim()
    .match(
      /^(?:proficiency in |knowledge of )?(?:at least one of|any one of|one of)\s*:?\s*(.+)$/i
    );
  if (!orMatch) {
    return { isOrGroup: false, options: [jobSkillName] };
  }
  const body = orMatch[1]!.replace(/\.$/, "").trim();
  const rawParts = body
    .split(/\s*(?:,|;|\bor\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);
  const options: string[] = [];
  for (const part of rawParts) {
    options.push(part);
    if (part.includes("/") && !part.includes(" ") && part.length <= 20) {
      for (const sub of part.split("/")) {
        const cleaned = sub.trim();
        if (cleaned) options.push(cleaned);
      }
    }
  }
  const unique = Array.from(new Set(options));
  return { isOrGroup: unique.length >= 2, options: unique };
}

function skillMatches(candidateSkill: string, jobSkillName: string): boolean {
  const c = norm(candidateSkill);
  const j = norm(jobSkillName);
  if (!c || !j) return false;
  if (c === j) return true;
  if (c.length === 1 && j.length === 1) return false;
  return (
    (c.length >= 1 && hasSkillWordMatch(j, c)) ||
    (j.length >= 1 && hasSkillWordMatch(c, j))
  );
}

function candidateMatchesSkillRequirement(
  candSkills: string[],
  jobSkillName: string
): boolean {
  const req = parseSkillRequirement(jobSkillName);
  if (req.isOrGroup) {
    return candSkills.some((cs) =>
      req.options.some((opt) => skillMatches(cs, opt))
    );
  }
  return candSkills.some((cs) => skillMatches(cs, jobSkillName));
}

function formatExperienceLevelText(
  level: NonNullable<CandidatePreferences["experienceLevel"]>
): string {
  switch (level) {
    case "fresher":
      return "Fresher · 0 years";
    default:
      return candidateExperienceLabels[level];
  }
}

function experienceCheck(
  prefs: CandidatePreferences,
  opp: MatchableOpportunityInput
): RequirementCheckItem {
  if (
    opp.experienceBand === "any" &&
    opp.minExperienceYears === null &&
    opp.maxExperienceYears === null
  ) {
    return {
      field: "experience",
      label: "Experience requirement",
      status: "not_disclosed",
      detail: "Employer did not specify a minimum experience requirement.",
      isMandatory: true,
    };
  }

  if (!prefs.experienceLevel) {
    return {
      field: "experience",
      label: "Experience requirement",
      status: "needs_confirmation",
      detail: "Add your experience level in preferences to check against this role.",
      isMandatory: true,
    };
  }

  const cand = experienceLevelRangeYears(prefs.experienceLevel);
  const minReq =
    opp.minExperienceYears !== null
      ? opp.minExperienceYears
      : opp.experienceBand === "fresher"
        ? 0
        : opp.experienceBand === "entry_0_2"
          ? 0
          : opp.experienceBand === "mid_2_5"
            ? 2
            : opp.experienceBand === "senior_5_plus"
              ? 5
              : 0;
  const maxReq =
    opp.maxExperienceYears !== null
      ? opp.maxExperienceYears
      : opp.experienceBand === "fresher"
        ? 1
        : opp.experienceBand === "entry_0_2"
          ? 2
          : opp.experienceBand === "mid_2_5"
            ? 5
            : null;

  const expLabel = formatExperienceLevelText(prefs.experienceLevel);
  if (cand.max < minReq) {
    return {
      field: "experience",
      label: "Experience requirement",
      status: "not_satisfied",
      detail: `Your profile (${expLabel}) is below the stated minimum of ${minReq} year(s).`,
      isMandatory: true,
    };
  }

  if (maxReq !== null && cand.min > maxReq) {
    return {
      field: "experience",
      label: "Experience requirement",
      status: "not_satisfied",
      detail: `Your profile (${expLabel}) exceeds the stated upper limit of ${maxReq} year(s).`,
      isMandatory: true,
    };
  }

  return {
    field: "experience",
    label: "Experience requirement",
    status: "satisfied",
    detail: `Matches your selected level: ${expLabel}.`,
    isMandatory: true,
  };
}

function compensationPreferenceCheck(
  prefs: CandidatePreferences,
  opp: MatchableOpportunityInput
): PreferenceRelevanceItem {
  if (prefs.expectedCtcMinLpa === null && prefs.expectedCtcMaxLpa === null) {
    return {
      field: "compensation",
      label: "Compensation preference",
      status: "not_disclosed",
      detail: "No expected CTC range configured in your profile.",
      isMandatory: false,
    };
  }

  if (opp.compensation.kind === "undisclosed") {
    return {
      field: "compensation",
      label: "Compensation preference",
      status: "not_disclosed",
      detail: "Employer has not disclosed compensation for this role.",
      isMandatory: false,
    };
  }

  if (opp.compensation.kind === "unpaid") {
    const expectsPaid = (prefs.expectedCtcMinLpa ?? 0) > 0;
    return {
      field: "compensation",
      label: "Compensation preference",
      status: expectsPaid ? "not_matched" : "matched",
      detail: expectsPaid
        ? "Listing is marked unpaid, below your expected pay range."
        : "Listing is unpaid (matches zero-minimum expectation).",
      isMandatory: false,
    };
  }

  const multiplier =
    opp.compensation.period === "annual"
      ? 1
      : opp.compensation.period === "monthly"
        ? 12
        : opp.compensation.period === "hourly"
          ? 2000
          : 1;

  const jobMinLpa =
    opp.compensation.minAmount !== null
      ? (opp.compensation.minAmount * multiplier) / 100000
      : null;
  const jobMaxLpa =
    opp.compensation.maxAmount !== null
      ? (opp.compensation.maxAmount * multiplier) / 100000
      : jobMinLpa;

  if (jobMinLpa === null && jobMaxLpa === null) {
    return {
      field: "compensation",
      label: "Compensation preference",
      status: "not_disclosed",
      detail: "Compensation structure disclosed without numeric bounds.",
      isMandatory: false,
    };
  }

  if (prefs.expectedCtcMinLpa !== null && jobMaxLpa !== null && jobMaxLpa < prefs.expectedCtcMinLpa) {
    return {
      field: "compensation",
      label: "Compensation preference",
      status: "not_matched",
      detail: `Upper disclosed pay (~₹${jobMaxLpa.toFixed(1)} LPA equiv.) is below your ₹${prefs.expectedCtcMinLpa} LPA minimum.`,
      isMandatory: false,
    };
  }

  if (prefs.expectedCtcMaxLpa !== null && jobMinLpa !== null && jobMinLpa > prefs.expectedCtcMaxLpa) {
    return {
      field: "compensation",
      label: "Compensation preference",
      status: "partial",
      detail: `Minimum disclosed pay (~₹${jobMinLpa.toFixed(1)} LPA equiv.) exceeds your ₹${prefs.expectedCtcMaxLpa} LPA target maximum.`,
      isMandatory: false,
    };
  }

  return {
    field: "compensation",
    label: "Compensation preference",
    status: "matched",
    detail: "Disclosed pay overlaps your expected compensation range.",
    isMandatory: false,
  };
}

/**
 * Transparent, rule-based smart job matcher (Milestone 6).
 *
 * Strictly separates mandatory eligibility checks from soft preference
 * relevance, never infers undisclosed eligibility criteria, and never claims
 * an employer will accept or shortlist a candidate.
 */
export function evaluateOpportunityMatch(
  prefs: CandidatePreferences,
  opp: MatchableOpportunityInput
): OpportunityMatchEvaluation {
  const checks: RequirementCheckItem[] = [];
  const preferenceRelevance: PreferenceRelevanceItem[] = [];
  const unavailableInfo: string[] = [];

  // 1. Education compatibility (mandatory when disclosed)
  const candidateEduCombined = [prefs.degree, prefs.qualification].filter(Boolean).join(" ");
  if (!opp.education || opp.education.length === 0) {
    unavailableInfo.push("Education / degree requirement");
    checks.push({
      field: "education",
      label: "Education / degree",
      status: "not_disclosed",
      detail: "Degree requirement was not disclosed by the source — confirm on the employer page.",
      isMandatory: true,
    });
  } else if (!candidateEduCombined) {
    checks.push({
      field: "education",
      label: "Education / degree",
      status: "needs_confirmation",
      detail: `Requires: ${opp.education.join(" · ")}. Add your degree to compare.`,
      isMandatory: true,
    });
  } else if (checkDegreeMatch(candidateEduCombined, opp.education)) {
    checks.push({
      field: "education",
      label: "Education / degree",
      status: "satisfied",
      detail: `Your qualification aligns with: ${opp.education.join(" · ")}.`,
      isMandatory: true,
    });
  } else {
    checks.push({
      field: "education",
      label: "Education / degree",
      status: "not_satisfied",
      detail: `Disclosed degrees: ${opp.education.join(" · ")}. Your profile lists "${candidateEduCombined}".`,
      isMandatory: true,
    });
  }

  // 2. Accepted degree branches (mandatory when disclosed)
  if (!opp.acceptedBranches || opp.acceptedBranches.length === 0) {
    unavailableInfo.push("Accepted degree branches");
    checks.push({
      field: "branch",
      label: "Accepted branches",
      status: "not_disclosed",
      detail: "Accepted branches were not specified by the source.",
      isMandatory: true,
    });
  } else if (!prefs.branch) {
    checks.push({
      field: "branch",
      label: "Accepted branches",
      status: "needs_confirmation",
      detail: `Accepted: ${opp.acceptedBranches.join(", ")}. Add your branch to check.`,
      isMandatory: true,
    });
  } else {
    const branchStatus = checkBranchMatch(prefs.branch, opp.acceptedBranches);
    if (branchStatus === "satisfied") {
      checks.push({
        field: "branch",
        label: "Accepted branches",
        status: "satisfied",
        detail: `Branch "${prefs.branch}" is compatible with: ${opp.acceptedBranches.join(", ")}.`,
        isMandatory: true,
      });
    } else if (branchStatus === "needs_confirmation") {
      checks.push({
        field: "branch",
        label: "Accepted branches",
        status: "needs_confirmation",
        detail: `Accepted branches include "${opp.acceptedBranches.join(", ")}". "${prefs.branch}" is not an exact match — confirm whether it qualifies as a related field on the official listing.`,
        isMandatory: true,
      });
    } else {
      checks.push({
        field: "branch",
        label: "Accepted branches",
        status: "not_satisfied",
        detail: `Accepted branches list "${opp.acceptedBranches.join(", ")}", which does not include "${prefs.branch}".`,
        isMandatory: true,
      });
    }
  }

  // 3. Graduation batch (mandatory when disclosed)
  if (!opp.graduationBatches || opp.graduationBatches.length === 0) {
    unavailableInfo.push("Eligible graduation batch");
    checks.push({
      field: "graduation_batch",
      label: "Graduation batch",
      status: "not_disclosed",
      detail: "Graduation batch restriction was not disclosed by the source.",
      isMandatory: true,
    });
  } else if (prefs.graduationYear === null) {
    checks.push({
      field: "graduation_batch",
      label: "Graduation batch",
      status: "needs_confirmation",
      detail: `Accepted batches: ${formatBatches(opp.graduationBatches)}. Add your graduation year to check.`,
      isMandatory: true,
    });
  } else if (opp.graduationBatches.includes(prefs.graduationYear)) {
    checks.push({
      field: "graduation_batch",
      label: "Graduation batch",
      status: "satisfied",
      detail: `Your graduation year ${prefs.graduationYear} is accepted: ${formatBatches(opp.graduationBatches)}.`,
      isMandatory: true,
    });
  } else {
    checks.push({
      field: "graduation_batch",
      label: "Graduation batch",
      status: "not_satisfied",
      detail: `Disclosed batches: ${formatBatches(opp.graduationBatches)}. Your profile lists ${prefs.graduationYear}.`,
      isMandatory: true,
    });
  }

  // 4. Experience
  checks.push(experienceCheck(prefs, opp));

  // 5. Academic percentage / CGPA criteria (when disclosed)
  if (!opp.academicRequirements) {
    unavailableInfo.push("Academic percentage / CGPA cut-off");
    checks.push({
      field: "academic_criteria",
      label: "Academic cut-off",
      status: "not_disclosed",
      detail: "No percentage or CGPA cut-off was disclosed by the source.",
      isMandatory: true,
    });
  } else {
    const thresholds = parseMinPercentOrCgpa(opp.academicRequirements);
    if (prefs.academicScore === null) {
      checks.push({
        field: "academic_criteria",
        label: "Academic cut-off",
        status: "needs_confirmation",
        detail: `Stated requirement: "${opp.academicRequirements}". Add your score or confirm directly.`,
        isMandatory: true,
      });
    } else if (prefs.academicScale === "percentage" && thresholds.percentage !== null) {
      checks.push({
        field: "academic_criteria",
        label: "Academic cut-off",
        status: prefs.academicScore >= thresholds.percentage ? "satisfied" : "not_satisfied",
        detail:
          prefs.academicScore >= thresholds.percentage
            ? `Your ${prefs.academicScore}% meets the stated ${thresholds.percentage}% threshold.`
            : `Your ${prefs.academicScore}% is below the stated ${thresholds.percentage}% requirement.`,
        isMandatory: true,
      });
    } else if (prefs.academicScale === "cgpa" && thresholds.cgpa !== null) {
      checks.push({
        field: "academic_criteria",
        label: "Academic cut-off",
        status: prefs.academicScore >= thresholds.cgpa ? "satisfied" : "not_satisfied",
        detail:
          prefs.academicScore >= thresholds.cgpa
            ? `Your ${prefs.academicScore} CGPA meets the stated ${thresholds.cgpa} CGPA threshold.`
            : `Your ${prefs.academicScore} CGPA is below the stated ${thresholds.cgpa} CGPA requirement.`,
        isMandatory: true,
      });
    } else {
      checks.push({
        field: "academic_criteria",
        label: "Academic cut-off",
        status: "needs_confirmation",
        detail: `Stated requirement: "${opp.academicRequirements}". Confirm scale equivalence on the official listing.`,
        isMandatory: true,
      });
    }
  }

  // 6. Backlog policy (when disclosed)
  if (!opp.backlogPolicy) {
    unavailableInfo.push("Backlog policy");
    checks.push({
      field: "backlog_policy",
      label: "Backlog policy",
      status: "not_disclosed",
      detail: "Backlog policy was not disclosed by the source.",
      isMandatory: true,
    });
  } else {
    const noActiveRequired = /no\s+(?:active|current|standing)\s+backlog|zero\s+backlog|0\s+backlog/i.test(
      opp.backlogPolicy
    );
    if (!noActiveRequired || prefs.backlogStatus === "prefer_not_to_say") {
      checks.push({
        field: "backlog_policy",
        label: "Backlog policy",
        status: "needs_confirmation",
        detail: `Stated policy: "${opp.backlogPolicy}". Confirm directly against your transcript.`,
        isMandatory: true,
      });
    } else if (prefs.backlogStatus === "none") {
      checks.push({
        field: "backlog_policy",
        label: "Backlog policy",
        status: "satisfied",
        detail: `Your profile indicates no active backlogs, matching "${opp.backlogPolicy}".`,
        isMandatory: true,
      });
    } else {
      checks.push({
        field: "backlog_policy",
        label: "Backlog policy",
        status: "not_satisfied",
        detail: `Stated policy "${opp.backlogPolicy}" conflicts with active backlogs in your profile.`,
        isMandatory: true,
      });
    }
  }

  // 7. Skills gap (required vs preferred)
  const candSkills = getAllCandidateSkills(prefs);
  const matchingRequired: string[] = [];
  const missingRequired: string[] = [];
  for (const s of opp.requiredSkills) {
    if (candidateMatchesSkillRequirement(candSkills, s.name)) {
      matchingRequired.push(s.name);
    } else {
      missingRequired.push(s.name);
    }
  }

  const matchingPreferred: string[] = [];
  const missingPreferred: string[] = [];
  for (const s of opp.preferredSkills) {
    if (candidateMatchesSkillRequirement(candSkills, s.name)) {
      matchingPreferred.push(s.name);
    } else {
      missingPreferred.push(s.name);
    }
  }

  const learningPriority: SkillsGapReport["learningPriority"] = [
    ...missingRequired.map((skill) => ({
      skill,
      priority: "high" as const,
      reason: "Listed as a required skill on this opportunity.",
    })),
    ...missingPreferred.map((skill) => ({
      skill,
      priority: "medium" as const,
      reason: "Listed as a preferred / nice-to-have skill on this opportunity.",
    })),
  ];

  if (opp.requiredSkills.length === 0) {
    unavailableInfo.push("Structured required skills list");
    checks.push({
      field: "required_skills",
      label: "Required skills",
      status: "not_disclosed",
      detail: "Structured required skills were not listed separately.",
      isMandatory: true,
    });
  } else if (candSkills.length === 0) {
    checks.push({
      field: "required_skills",
      label: "Required skills",
      status: "needs_confirmation",
      detail: `Lists ${opp.requiredSkills.length} required skill(s). Add your skills to compare.`,
      isMandatory: true,
    });
  } else {
    checks.push({
      field: "required_skills",
      label: "Required skills",
      status: missingRequired.length === 0 ? "satisfied" : "needs_confirmation",
      detail:
        missingRequired.length === 0
          ? `All ${matchingRequired.length} listed required skill(s) appear in your profile.`
          : `${matchingRequired.length} of ${opp.requiredSkills.length} listed required skill(s) match; review missing: ${missingRequired.join(", ")}.`,
      isMandatory: true,
    });
  }

  // Preference relevance (soft checks — NEVER force "does_not_match"!)
  const cityNames = opp.locations.map((l) => l.city.toLowerCase());
  const stateNames = opp.locations.map((l) => l.state.toLowerCase());
  const isPanIndia = opp.locations.some((l) => l.isRemoteProxy || l.state === "Pan-India");
  if (prefs.preferredCities.length === 0 && prefs.preferredStates.length === 0) {
    preferenceRelevance.push({
      field: "location",
      label: "Location preference",
      status: "not_disclosed",
      detail: "No preferred Indian city or state configured.",
      isMandatory: false,
    });
  } else if (isPanIndia && (prefs.workModes.length === 0 || prefs.workModes.includes("remote"))) {
    preferenceRelevance.push({
      field: "location",
      label: "Location preference",
      status: "matched",
      detail: "Pan-India / remote eligibility within India.",
      isMandatory: false,
    });
  } else {
    const cityMatch = prefs.preferredCities.some((c) => cityNames.includes(c.toLowerCase()));
    const stateMatch = prefs.preferredStates.some((st) => stateNames.includes(st.toLowerCase()));
    preferenceRelevance.push({
      field: "location",
      label: "Location preference",
      status: cityMatch ? "matched" : stateMatch ? "partial" : "not_matched",
      detail: cityMatch
        ? `Matches preferred city (${opp.locations.map((l) => l.city).join(", ")}).`
        : stateMatch
          ? `In a preferred state (${opp.locations.map((l) => l.state).join(", ")}).`
          : `Role location (${opp.locations.map((l) => l.city).join(", ") || "Not specified"}) is outside your preferred cities/states.`,
      isMandatory: false,
    });
  }

  preferenceRelevance.push(
    prefs.workModes.length === 0
      ? {
          field: "work_mode",
          label: "Work mode",
          status: "not_disclosed",
          detail: `Listing is ${workModeLabels[opp.workMode]} (no preference set).`,
          isMandatory: false,
        }
      : {
          field: "work_mode",
          label: "Work mode",
          status: prefs.workModes.includes(opp.workMode) ? "matched" : "not_matched",
          detail: prefs.workModes.includes(opp.workMode)
            ? `Matches your preferred work mode (${workModeLabels[opp.workMode]}).`
            : `Listing is ${workModeLabels[opp.workMode]}; your preferences list ${prefs.workModes.map((m) => workModeLabels[m]).join(", ")}.`,
          isMandatory: false,
        }
  );

  preferenceRelevance.push(
    prefs.employmentTypes.length === 0
      ? {
          field: "employment_type",
          label: "Employment type",
          status: "not_disclosed",
          detail: `Listing is ${employmentTypeLabels[opp.employmentType]} (no preference set).`,
          isMandatory: false,
        }
      : {
          field: "employment_type",
          label: "Employment type",
          status: prefs.employmentTypes.includes(opp.employmentType) ? "matched" : "not_matched",
          detail: prefs.employmentTypes.includes(opp.employmentType)
            ? `Matches preferred type (${employmentTypeLabels[opp.employmentType]}).`
            : `Listing is ${employmentTypeLabels[opp.employmentType]}.`,
          isMandatory: false,
        }
  );

  preferenceRelevance.push(compensationPreferenceCheck(prefs, opp));

  if (prefs.desiredRoles.length === 0 && prefs.industries.length === 0) {
    preferenceRelevance.push({
      field: "role_industry",
      label: "Role & industry fit",
      status: "not_disclosed",
      detail: "No desired roles or industries configured.",
      isMandatory: false,
    });
  } else {
    const titleLower = `${opp.title} ${opp.categoryName ?? ""}`.toLowerCase();
    const roleHit = prefs.desiredRoles.some((r) => titleLower.includes(r.toLowerCase()));
    const indHit = Boolean(
      opp.industry &&
        prefs.industries.some((ind) => opp.industry!.toLowerCase().includes(ind.toLowerCase()))
    );
    preferenceRelevance.push({
      field: "role_industry",
      label: "Role & industry fit",
      status: roleHit && indHit ? "matched" : roleHit || indHit ? "partial" : "not_matched",
      detail:
        roleHit && indHit
          ? "Matches both desired role keywords and industry preference."
          : roleHit
            ? "Title/category aligns with your desired role keywords."
            : indHit
              ? `Employer industry (${opp.industry}) matches your preference.`
              : "Does not directly match your entered role keywords or industries.",
      isMandatory: false,
    });
  }

  preferenceRelevance.push(
    opp.preferredSkills.length === 0
      ? {
          field: "preferred_skills",
          label: "Preferred skills",
          status: "not_disclosed",
          detail: "No preferred skills listed separately.",
          isMandatory: false,
        }
      : {
          field: "preferred_skills",
          label: "Preferred skills",
          status:
            matchingPreferred.length === opp.preferredSkills.length
              ? "matched"
              : matchingPreferred.length > 0
                ? "partial"
                : "not_matched",
          detail: `${matchingPreferred.length} of ${opp.preferredSkills.length} preferred skill(s) match your profile.`,
          isMandatory: false,
        }
  );

  // Determine exact 3-state eligibility outcome strictly from mandatory checks
  const hasMismatch = checks.some((c) => c.status === "not_satisfied");
  const hasUnknownOrConfirm = checks.some(
    (c) => c.status === "needs_confirmation" || c.status === "not_disclosed"
  );

  let eligibilityStatus: EligibilityOutcome;
  let eligibilityLabel: string;
  let eligibilityDescription: string;

  if (hasMismatch) {
    eligibilityStatus = "does_not_match";
    eligibilityLabel = "Does not match a stated requirement";
    eligibilityDescription =
      "At least one explicitly disclosed requirement does not match your entered preferences. Verify on the official listing in case exceptions apply.";
  } else if (hasUnknownOrConfirm) {
    eligibilityStatus = "potential_match";
    eligibilityLabel = "Potential match";
    eligibilityDescription =
      "No stated requirement conflicts with your profile, but one or more eligibility details are missing or need confirmation.";
  } else {
    eligibilityStatus = "likely_eligible";
    eligibilityLabel = "Likely eligible";
    eligibilityDescription =
      "All disclosed mandatory requirements match your entered profile. This does not guarantee shortlisting or employer acceptance.";
  }

  const summaryPoints: string[] = [];
  for (const c of checks) {
    if (c.status === "satisfied" || c.status === "not_satisfied") {
      summaryPoints.push(c.detail);
    }
  }
  for (const p of preferenceRelevance) {
    if (p.status === "matched") {
      summaryPoints.push(p.detail);
    }
  }

  const eligibilityWeight =
    eligibilityStatus === "likely_eligible"
      ? 200
      : eligibilityStatus === "potential_match"
        ? 100
        : 0;
  const satisfiedCount = checks.filter((c) => c.status === "satisfied").length;
  const prefMatchedCount = preferenceRelevance.filter((p) => p.status === "matched").length;
  const internalRank =
    eligibilityWeight + satisfiedCount * 10 + prefMatchedCount * 4 + matchingRequired.length * 3;

  return {
    eligibilityStatus,
    eligibilityLabel,
    eligibilityDescription,
    checks,
    preferenceRelevance,
    skillsGap: {
      matchingRequired,
      missingRequired,
      matchingPreferred,
      missingPreferred,
      learningPriority,
    },
    summaryPoints: summaryPoints.slice(0, 6),
    unavailableInfo,
    internalRank,
  };
}
