import type {
  DuplicateMatchCandidate,
  EmploymentType,
  OpportunityStatus,
} from "@/types/domain";

export interface DuplicateProbeInput {
  excludeOpportunityId?: string | null;
  companyId?: string | null;
  companyName?: string | null;
  title: string;
  locationIds?: string[];
  employmentType?: EmploymentType | null;
  descriptionText?: string | null;
  externalJobId?: string | null;
  sourceUrl?: string | null;
  applicationUrl?: string | null;
}

export interface DuplicateCandidateSourceRecord {
  id: string;
  companyId: string;
  companyName: string;
  title: string;
  status: OpportunityStatus;
  employmentType?: EmploymentType;
  descriptionText?: string;
  locationIds: string[];
  externalJobIds: string[];
  urls: string[];
}

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "job",
  "role",
  "hiring",
  "drive",
  "opening",
  "position",
  "india",
  "of",
  "in",
  "at",
  "to",
  "we",
  "are",
  "will",
  "you",
  "your",
  "our",
  "this",
  "that",
  "from",
  "have",
  "has",
  "be",
  "is",
  "or",
  "on",
  "as",
  "by",
]);

export function normalizeUrlForComparison(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const path = parsed.pathname.replace(/\/+$/, "").toLowerCase();
    // Drop common tracking parameters so identical postings match across shares.
    const keptParams = new URLSearchParams();
    for (const [k, v] of parsed.searchParams.entries()) {
      const lower = k.toLowerCase();
      if (
        lower.startsWith("utm_") ||
        lower === "ref" ||
        lower === "source" ||
        lower === "fbclid" ||
        lower === "gclid" ||
        lower === "src" ||
        lower === "trackingid" ||
        lower === "trk"
      ) {
        continue;
      }
      keptParams.append(lower, v);
    }
    keptParams.sort();
    const qs = keptParams.toString();
    return qs ? `${host}${path}?${qs}` : `${host}${path}`;
  } catch {
    return null;
  }
}

function normalizeCompanyName(name: string | null | undefined): string {
  if (!name) return "";
  return name
    .toLowerCase()
    .replace(/\b(pvt\.?|private|ltd\.?|limited|inc\.?|llp|corp\.?|corporation|india)\b/g, " ")
    .replace(/[^a-z0-9]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeText(input: string, maxTokens = 160): Set<string> {
  const words = input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  return new Set(words.slice(0, maxTokens));
}

function tokenizeTitle(title: string): Set<string> {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
  return new Set(words);
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Enhanced multi-signal duplicate detector (Milestone 4).
 * Uses requisition ID, normalized URL, company identity (ID or normalized name),
 * normalized title, overlapping locations, employment type, and description
 * similarity. Never assumes two opportunities are duplicates solely because
 * their titles match across unrelated companies, and never auto-merges.
 */
export function findPotentialDuplicates(
  probe: DuplicateProbeInput,
  existingRecords: DuplicateCandidateSourceRecord[]
): DuplicateMatchCandidate[] {
  const probeReqId = probe.externalJobId?.trim().toLowerCase() || null;
  const probeUrls = new Set(
    [
      normalizeUrlForComparison(probe.sourceUrl),
      normalizeUrlForComparison(probe.applicationUrl),
    ].filter((u): u is string => Boolean(u))
  );
  const probeTokens = tokenizeTitle(probe.title);
  const probeDescTokens = probe.descriptionText
    ? tokenizeText(probe.descriptionText)
    : new Set<string>();
  const probeLocationSet = new Set(probe.locationIds ?? []);
  const probeCompanyNorm = normalizeCompanyName(probe.companyName);

  const matches: DuplicateMatchCandidate[] = [];

  for (const record of existingRecords) {
    if (probe.excludeOpportunityId && record.id === probe.excludeOpportunityId) {
      continue;
    }

    const reasons: string[] = [];
    const signals = new Set<NonNullable<DuplicateMatchCandidate["signals"]>[number]>();
    let score = 0;
    let isHigh = false;

    // Compute company identity first so generic req IDs (e.g. "1001") don't cross-match unrelated employers.
    const sameCompanyById = Boolean(probe.companyId && record.companyId === probe.companyId);
    const sameCompanyByName =
      !sameCompanyById &&
      Boolean(
        probeCompanyNorm &&
          probeCompanyNorm.length >= 2 &&
          probeCompanyNorm === normalizeCompanyName(record.companyName)
      );
    const hasDistinctCompanies =
      Boolean((probe.companyId || probeCompanyNorm) && (record.companyId || record.companyName)) &&
      !sameCompanyById &&
      !sameCompanyByName;

    // 1. Exact requisition / external ID match (scoped to same or unspecified company)
    if (
      probeReqId &&
      !hasDistinctCompanies &&
      record.externalJobIds.some((id) => id.trim().toLowerCase() === probeReqId)
    ) {
      reasons.push(`Matching requisition ID (${probe.externalJobId?.trim()})`);
      signals.add("requisition_id");
      score += 55;
      isHigh = true;
    }

    // 2. Normalized source or employer application URL match
    const normalizedExistingUrls = record.urls
      .map((u) => normalizeUrlForComparison(u))
      .filter((u): u is string => Boolean(u));
    const hasUrlMatch = normalizedExistingUrls.some((u) => probeUrls.has(u));
    if (hasUrlMatch) {
      reasons.push("Matching source or official application URL");
      signals.add("url");
      score += 50;
      isHigh = true;
    }

    // 3. Company identity check (strict ID match OR normalized name match)
    const sameCompany = sameCompanyById || sameCompanyByName;

    const overlappingLocations = record.locationIds.some((locId) =>
      probeLocationSet.has(locId)
    );
    const employmentMatches = Boolean(
      probe.employmentType &&
        record.employmentType &&
        probe.employmentType === record.employmentType
    );

    // Description similarity (only computed when both have meaningful prose)
    const recordDescTokens = record.descriptionText
      ? tokenizeText(record.descriptionText)
      : new Set<string>();
    const descSim =
      probeDescTokens.size >= 8 && recordDescTokens.size >= 8
        ? jaccardSimilarity(probeDescTokens, recordDescTokens)
        : 0;

    if (sameCompany) {
      const normalizedProbeTitle = probe.title.trim().toLowerCase();
      const normalizedRecordTitle = record.title.trim().toLowerCase();
      const titleSim = jaccardSimilarity(
        probeTokens,
        tokenizeTitle(record.title)
      );

      if (normalizedProbeTitle && normalizedProbeTitle === normalizedRecordTitle) {
        reasons.push("Same company and identical job title");
        signals.add("company_title");
        score += 40;
        isHigh = true;
      } else if (titleSim >= 0.6) {
        reasons.push(
          overlappingLocations
            ? "Same company, very similar title, and overlapping location"
            : "Same company and similar job title"
        );
        signals.add("company_title");
        score += 28;
        if (overlappingLocations && titleSim >= 0.75) {
          isHigh = true;
        }
      }

      if (descSim >= 0.45) {
        reasons.push(
          `Similar job description (${Math.round(descSim * 100)}% overlap)`
        );
        signals.add("description");
        score += Math.round(descSim * 30);
        if (descSim >= 0.65) {
          isHigh = true;
        }
      }

      if (overlappingLocations && reasons.length > 0) {
        signals.add("location");
        score += 10;
      }

      if (employmentMatches && reasons.length > 0) {
        reasons.push("Matching employment type");
        signals.add("employment_type");
        score += 8;
      }
    } else if (descSim >= 0.7 && (overlappingLocations || employmentMatches)) {
      // Cross-company identical JD body (e.g., staffing copy or renamed entity):
      // flag as medium review signal, never auto-merge, never title-only.
      reasons.push(
        `Very high description similarity (${Math.round(descSim * 100)}%) across similarly structured role`
      );
      signals.add("description");
      if (overlappingLocations) signals.add("location");
      if (employmentMatches) signals.add("employment_type");
      score += 25;
    }

    if (reasons.length > 0) {
      matches.push({
        opportunityId: record.id,
        title: record.title,
        companyId: record.companyId,
        companyName: record.companyName,
        status: record.status,
        employmentType: record.employmentType,
        confidence: isHigh ? "high" : "medium",
        score: Math.min(100, score),
        signals: Array.from(signals),
        reasons,
      });
    }
  }

  return matches.sort((a, b) => {
    if (a.confidence !== b.confidence) {
      return a.confidence === "high" ? -1 : 1;
    }
    if ((b.score ?? 0) !== (a.score ?? 0)) {
      return (b.score ?? 0) - (a.score ?? 0);
    }
    return b.reasons.length - a.reasons.length;
  });
}
