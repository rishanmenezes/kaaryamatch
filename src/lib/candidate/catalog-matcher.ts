import type {
  CandidatePreferences,
  PersonalizedMode,
} from "@/lib/candidate/preferences";
import {
  evaluateOpportunityMatch,
  type MatchableOpportunityInput,
  type OpportunityMatchEvaluation,
} from "@/lib/candidate/matching-engine";

export const MAX_FULL_DATABASE_MATCH_SCAN = 2500;

export interface CatalogMatchRecord extends MatchableOpportunityInput {
  id: string;
  status?: string;
  firstDiscoveredAt: string;
  applicationDeadline: string | null;
}

export interface FullCatalogMatchSummary {
  scope: "full_database" | "filtered_database";
  totalPublished: number;
  totalEvaluated: number;
  truncated: boolean;
  likelyEligibleCount: number;
  potentialMatchCount: number;
  doesNotMatchCount: number;
  incompleteEligibilityCount: number;
  totalMatched: number;
}

export interface FullCatalogMatchSelection {
  orderedIds: string[];
  pageIds: string[];
  evaluationsById: Record<string, OpportunityMatchEvaluation>;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: FullCatalogMatchSummary;
}

/**
 * Pure, deterministic full-catalog evaluator shared by live and Supabase data.
 * Evaluates candidate preferences strictly
 * in memory for the duration of a single request and never persists state.
 */
export function runFullCatalogPersonalizedMatch(params: {
  records: CatalogMatchRecord[];
  preferences: CandidatePreferences;
  mode: PersonalizedMode;
  page: number;
  pageSize: number;
  totalPublished: number;
  hasActiveSearchFilters: boolean;
  truncated: boolean;
}): FullCatalogMatchSelection {
  const {
    records,
    preferences,
    mode,
    totalPublished,
    hasActiveSearchFilters,
    truncated,
  } = params;
  const pageSize = Math.max(1, Math.min(24, Math.floor(params.pageSize) || 8));

  let likelyEligibleCount = 0;
  let potentialMatchCount = 0;
  let doesNotMatchCount = 0;
  let incompleteEligibilityCount = 0;

  const evaluated = records.map((rec) => {
    const evaluation = evaluateOpportunityMatch(preferences, rec);
    if (evaluation.eligibilityStatus === "likely_eligible") {
      likelyEligibleCount += 1;
    } else if (evaluation.eligibilityStatus === "potential_match") {
      potentialMatchCount += 1;
    } else {
      doesNotMatchCount += 1;
    }
    if (evaluation.unavailableInfo.length > 0) {
      incompleteEligibilityCount += 1;
    }
    return { rec, evaluation };
  });

  let selected = evaluated;
  if (mode === "likely_eligible") {
    selected = evaluated.filter(
      (e) => e.evaluation.eligibilityStatus === "likely_eligible"
    );
  } else if (mode === "potential_match") {
    selected = evaluated.filter(
      (e) => e.evaluation.eligibilityStatus === "potential_match"
    );
  } else if (mode === "matching") {
    selected = evaluated.filter(
      (e) => e.evaluation.eligibilityStatus !== "does_not_match"
    );
  } else if (mode === "recent_matching") {
    selected = evaluated.filter(
      (e) => e.evaluation.eligibilityStatus !== "does_not_match"
    );
  } else if (mode === "deadlines_matching") {
    const nowMs = Date.now();
    selected = evaluated.filter((e) => {
      if (e.evaluation.eligibilityStatus === "does_not_match") return false;
      if (e.rec.status === "closed" || e.rec.status === "expired" || e.rec.status === "archived") {
        return false;
      }
      if (!e.rec.applicationDeadline) return false;
      const deadlineStr = /^\d{4}-\d{2}-\d{2}$/.test(e.rec.applicationDeadline.trim())
        ? `${e.rec.applicationDeadline.trim()}T23:59:59+05:30`
        : e.rec.applicationDeadline;
      const ms = Date.parse(deadlineStr);
      return Number.isFinite(ms) && ms >= nowMs;
    });
  }

  selected.sort((a, b) => {
    if (mode === "recent_matching") {
      return (
        Date.parse(b.rec.firstDiscoveredAt) - Date.parse(a.rec.firstDiscoveredAt)
      );
    }
    if (mode === "deadlines_matching") {
      return (
        Date.parse(a.rec.applicationDeadline ?? "9999-12-31") -
        Date.parse(b.rec.applicationDeadline ?? "9999-12-31")
      );
    }
    if (b.evaluation.internalRank !== a.evaluation.internalRank) {
      return b.evaluation.internalRank - a.evaluation.internalRank;
    }
    return (
      Date.parse(b.rec.firstDiscoveredAt) - Date.parse(a.rec.firstDiscoveredAt)
    );
  });

  const totalMatched = selected.length;
  const totalPages = totalMatched === 0 ? 0 : Math.ceil(totalMatched / pageSize);
  const safePage =
    totalPages === 0 ? 1 : Math.min(Math.max(1, Math.floor(params.page) || 1), totalPages);
  const offset = (safePage - 1) * pageSize;
  const pageSlice = selected.slice(offset, offset + pageSize);

  const evaluationsById: Record<string, OpportunityMatchEvaluation> = {};
  for (const entry of pageSlice) {
    evaluationsById[entry.rec.id] = entry.evaluation;
  }

  return {
    orderedIds: selected.map((e) => e.rec.id),
    pageIds: pageSlice.map((e) => e.rec.id),
    evaluationsById,
    page: safePage,
    pageSize,
    totalPages,
    summary: {
      scope: hasActiveSearchFilters ? "filtered_database" : "full_database",
      totalPublished,
      totalEvaluated: records.length,
      truncated,
      likelyEligibleCount,
      potentialMatchCount,
      doesNotMatchCount,
      incompleteEligibilityCount,
      totalMatched,
    },
  };
}
