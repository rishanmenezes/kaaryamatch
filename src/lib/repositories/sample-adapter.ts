import {
  SAMPLE_CATEGORIES,
  SAMPLE_COMPANIES,
  SAMPLE_EVENTS,
  SAMPLE_LOCATIONS,
  SAMPLE_OPPORTUNITIES,
  SAMPLE_SKILLS,
  SAMPLE_SOURCES,
  SAMPLE_SOURCE_REFERENCES,
  SAMPLE_STATUS_HISTORY,
} from "@/lib/fixtures/dev-sample-data";
import type { CompensationBand, OpportunityQuery } from "@/lib/filters";
import type {
  CompanyDirectoryItem,
  HiringEventView,
  HydratedSourceReference,
  Location,
  Opportunity,
  OpportunityCardView,
  Skill,
} from "@/types/domain";
import type { DataContext } from "@/lib/repositories/types";
import {
  MAX_FULL_DATABASE_MATCH_SCAN,
  runFullCatalogPersonalizedMatch,
  type CatalogMatchRecord,
} from "@/lib/candidate/catalog-matcher";
import {
  haversineDistanceKm,
  roundDistanceKm,
  type LocationPrecisionLevel,
} from "@/lib/geo/distance";
import { SAMPLE_OPPORTUNITY_COORDINATES } from "@/lib/geo/sample-coordinates";

const companyById = new Map(SAMPLE_COMPANIES.map((c) => [c.id, c]));
const locationBySlug = new Map(SAMPLE_LOCATIONS.map((l) => [l.slug, l]));
const categoryBySlug = new Map(SAMPLE_CATEGORIES.map((c) => [c.slug, c]));
const skillBySlug = new Map(SAMPLE_SKILLS.map((s) => [s.slug, s]));
const sourceById = new Map(SAMPLE_SOURCES.map((s) => [s.id, s]));

function hydrateLocations(slugs: string[]): Location[] {
  return slugs
    .map((slug) => locationBySlug.get(slug))
    .filter((loc): loc is Location => Boolean(loc));
}

function hydrateSkills(slugs: string[]): Skill[] {
  return slugs
    .map((slug) => skillBySlug.get(slug))
    .filter((sk): sk is Skill => Boolean(sk));
}

function hydrateReferences(opportunityId: string): HydratedSourceReference[] {
  return SAMPLE_SOURCE_REFERENCES.filter((r) => r.opportunityId === opportunityId)
    .map((ref) => {
      const source = sourceById.get(ref.sourceId);
      if (!source) return null;
      return { ...ref, source };
    })
    .filter((item): item is HydratedSourceReference => Boolean(item))
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
}

function toCardView(opp: Opportunity): OpportunityCardView | null {
  const company = companyById.get(opp.companyId);
  if (!company) return null;

  const refs = hydrateReferences(opp.id);
  const primarySource = refs.find((r) => r.isPrimary) ?? refs[0] ?? null;

  return {
    id: opp.id,
    slug: opp.slug,
    title: opp.title,
    summary: opp.summary,
    company: {
      id: company.id,
      slug: company.slug,
      name: company.name,
      industry: company.industry,
      sector: company.sector,
      isVerified: company.isVerified,
      isSample: company.isSample,
    },
    category: categoryBySlug.get(opp.categorySlug) ?? null,
    locations: hydrateLocations(opp.locationSlugs),
    workMode: opp.workMode,
    employmentType: opp.employmentType,
    experienceBand: opp.experienceBand,
    minExperienceYears: opp.minExperienceYears,
    maxExperienceYears: opp.maxExperienceYears,
    graduationBatches: opp.graduationBatches,
    education: opp.education,
    acceptedBranches: opp.acceptedBranches ?? null,
    academicRequirements: opp.academicRequirements ?? null,
    backlogPolicy: opp.backlogPolicy ?? null,
    compensation: opp.compensation,
    requiredSkills: hydrateSkills(opp.requiredSkillSlugs),
    preferredSkills: hydrateSkills(opp.preferredSkillSlugs),
    status: opp.status,
    applicationDeadline: opp.applicationDeadline,
    firstDiscoveredAt: opp.firstDiscoveredAt,
    lastVerifiedAt: opp.lastVerifiedAt,
    primarySource,
    sourceCount: refs.length,
    sourceNames: refs.map((r) => r.source.name),
    sourceLinks: refs.map((r) => ({
      id: r.id,
      sourceSlug: r.source.slug,
      sourceName: r.source.name,
      sourceUrl: r.sourceUrl,
      applicationUrl: r.applicationUrl,
      isPrimary: r.isPrimary,
    })),
    officialApplicationUrl: opp.officialApplicationUrl,
    needsReverification: Boolean(opp.needsReverification),
    isSample: Boolean(opp.isSample),
  };
}

function toEventView(event: (typeof SAMPLE_EVENTS)[number]): HiringEventView | null {
  const company = companyById.get(event.companyId);
  if (!company) return null;
  const opp = event.opportunityId
    ? SAMPLE_OPPORTUNITIES.find((o) => o.id === event.opportunityId) ?? null
    : null;

  return {
    event,
    company: {
      id: company.id,
      slug: company.slug,
      name: company.name,
      industry: company.industry,
      sector: company.sector,
      isSample: company.isSample,
    },
    location: locationBySlug.get(event.locationSlug) ?? null,
    opportunity: opp
      ? {
          id: opp.id,
          slug: opp.slug,
          title: opp.title,
          employmentType: opp.employmentType,
        }
      : null,
  };
}

function annualEquivalentBounds(opp: Opportunity): {
  min: number | null;
  max: number | null;
} {
  const { kind, period, maxAmount, minAmount } = opp.compensation;
  if (kind === "undisclosed" || kind === "unpaid") {
    return { min: null, max: null };
  }
  const scale = period === "annual" ? 1 : period === "monthly" ? 12 : null;
  if (scale === null) return { min: null, max: null };
  const rawMin = minAmount !== null ? minAmount * scale : null;
  const rawMax = maxAmount !== null ? maxAmount * scale : null;
  return {
    min: rawMin ?? rawMax,
    max: rawMax ?? rawMin,
  };
}

function matchesCompensation(
  opp: Opportunity,
  band: CompensationBand,
  ctcMinLpa: number | null,
  ctcMaxLpa: number | null
): boolean {
  const { min: effMin, max: effMax } = annualEquivalentBounds(opp);

  if (band === "disclosed_only" && opp.compensation.kind === "undisclosed") {
    return false;
  }
  if (band === "undisclosed_only" && opp.compensation.kind !== "undisclosed") {
    return false;
  }
  if (band === "paid_internship") {
    if (
      opp.employmentType !== "internship" ||
      opp.compensation.kind !== "stipend_range" ||
      (opp.compensation.maxAmount ?? opp.compensation.minAmount ?? 0) <= 0
    ) {
      return false;
    }
  }
  if (band === "monthly_salary") {
    if (
      opp.compensation.period !== "monthly" ||
      !["salary_range", "stipend_range", "pay_scale"].includes(
        opp.compensation.kind
      )
    ) {
      return false;
    }
  }
  if (band === "under_4_lpa" && (effMin === null || effMin > 400000)) {
    return false;
  }
  if (
    band === "4_to_8_lpa" &&
    (effMax === null || effMin === null || effMax < 400000 || effMin > 800000)
  ) {
    return false;
  }
  if (
    band === "8_to_15_lpa" &&
    (effMax === null || effMin === null || effMax < 800000 || effMin > 1500000)
  ) {
    return false;
  }
  if (band === "above_15_lpa" && (effMax === null || effMax < 1500000)) {
    return false;
  }

  if (ctcMinLpa !== null) {
    if (effMax === null || effMax < ctcMinLpa * 100000) return false;
  }
  if (ctcMaxLpa !== null) {
    if (effMin === null || effMin > ctcMaxLpa * 100000) return false;
  }

  return true;
}

function computeRelevanceScore(opp: Opportunity, q: string): number {
  const needle = q.trim().toLowerCase();
  if (!needle) return 0;

  const tokens = needle.split(/\s+/).filter(Boolean);
  const company = companyById.get(opp.companyId);
  const locations = hydrateLocations(opp.locationSlugs);
  const skills = hydrateSkills([
    ...opp.requiredSkillSlugs,
    ...opp.preferredSkillSlugs,
  ]);
  const category = categoryBySlug.get(opp.categorySlug);

  const titleLower = opp.title.toLowerCase();
  const companyLower = (company?.name ?? "").toLowerCase();
  const skillsText = skills.map((s) => `${s.name} ${s.domain}`).join(" ").toLowerCase();
  const locText = locations.map((l) => `${l.city} ${l.state}`).join(" ").toLowerCase();
  const catText = (category?.name ?? "").toLowerCase();
  const summaryText = opp.summary.toLowerCase();
  const bodyText = [
    ...opp.description,
    ...opp.responsibilities,
    ...(opp.education ?? []),
    ...(opp.acceptedBranches ?? []),
    ...(opp.eligibilityNotes ?? []),
  ]
    .join(" ")
    .toLowerCase();

  const fullHaystack = `${titleLower} ${companyLower} ${company?.industry.toLowerCase() ?? ""} ${catText} ${skillsText} ${locText} ${summaryText} ${bodyText}`;

  const allTokensMatch = tokens.every((tok) => fullHaystack.includes(tok));
  if (!allTokensMatch && !fullHaystack.includes(needle)) return -1;

  let score = 0;
  if (titleLower === needle) score += 12;
  else if (titleLower.startsWith(needle)) score += 8;
  else if (titleLower.includes(needle)) score += 5;

  if (companyLower.includes(needle)) score += 4;
  if (skillsText.includes(needle)) score += 3.5;

  for (const tok of tokens) {
    if (titleLower.includes(tok)) score += 2.5;
    if (companyLower.includes(tok)) score += 1.8;
    if (skillsText.includes(tok)) score += 1.5;
    if (catText.includes(tok)) score += 1.2;
    if (locText.includes(tok)) score += 1.2;
    if (summaryText.includes(tok)) score += 0.8;
    if (bodyText.includes(tok)) score += 0.5;
  }

  return score;
}

function matchesExperienceFilter(
  opp: Opportunity,
  exp: OpportunityQuery["experience"]
): boolean {
  if (!exp) return true;
  switch (exp) {
    case "internship":
      return opp.employmentType === "internship";
    case "fresher":
      return opp.experienceBand === "fresher" || opp.minExperienceYears === 0;
    case "entry_0_1":
      return (
        opp.experienceBand === "fresher" ||
        (opp.minExperienceYears !== null &&
          opp.minExperienceYears <= 1 &&
          (opp.maxExperienceYears ?? opp.minExperienceYears) >= 0)
      );
    case "entry_1_2":
      return (
        opp.experienceBand === "entry_0_2" ||
        (opp.minExperienceYears !== null &&
          opp.minExperienceYears <= 2 &&
          (opp.maxExperienceYears ?? 99) >= 1)
      );
    case "entry_0_2":
      return (
        opp.experienceBand === "fresher" ||
        opp.experienceBand === "entry_0_2" ||
        (opp.minExperienceYears !== null && opp.minExperienceYears <= 2)
      );
    case "mid_2_5":
      return (
        opp.experienceBand === "mid_2_5" ||
        (opp.minExperienceYears !== null &&
          opp.minExperienceYears <= 5 &&
          (opp.maxExperienceYears ?? 99) >= 2)
      );
    case "senior_5_plus":
      return (
        opp.experienceBand === "senior_5_plus" ||
        (opp.minExperienceYears !== null && opp.minExperienceYears >= 5) ||
        (opp.maxExperienceYears !== null && opp.maxExperienceYears >= 5)
      );
    case "any":
      return opp.experienceBand === "any";
    default:
      return true;
  }
}

function filterOpportunities(query: OpportunityQuery): Array<{
  opp: Opportunity;
  score: number;
}> {
  const minDateMs = (() => {
    const now = Date.now();
    switch (query.postedWithin) {
      case "24h":
        return now - 24 * 60 * 60 * 1000;
      case "3d":
        return now - 3 * 24 * 60 * 60 * 1000;
      case "7d":
        return now - 7 * 24 * 60 * 60 * 1000;
      case "30d":
        return now - 30 * 24 * 60 * 60 * 1000;
      default:
        return null;
    }
  })();

  const results: Array<{ opp: Opportunity; score: number }> = [];

  for (const opp of SAMPLE_OPPORTUNITIES) {
    const score = computeRelevanceScore(opp, query.q);
    if (score < 0) continue;

    if (query.locations.length > 0) {
      const hasLoc = query.locations.some((slug) =>
        opp.locationSlugs.includes(slug)
      );
      if (!hasLoc) continue;
    }

    if (query.states.length > 0) {
      const locs = hydrateLocations(opp.locationSlugs);
      const hasState = query.states.some((st) => {
        const lower = st.toLowerCase();
        return locs.some(
          (l) =>
            l.state.toLowerCase() === lower ||
            (l.isRemoteProxy && lower === "pan-india")
        );
      });
      if (!hasState) continue;
    }

    if (query.sources.length > 0) {
      const refs = hydrateReferences(opp.id);
      const hasSource = query.sources.some((slug) =>
        refs.some((r) => r.source.slug === slug)
      );
      if (!hasSource) continue;
    }

    if (
      query.employmentTypes.length > 0 &&
      !query.employmentTypes.includes(opp.employmentType)
    ) {
      continue;
    }

    if (!matchesExperienceFilter(opp, query.experience)) continue;

    if (query.workModes.length > 0 && !query.workModes.includes(opp.workMode)) {
      continue;
    }

    if (
      !matchesCompensation(
        opp,
        query.compensation,
        query.ctcMinLpa,
        query.ctcMaxLpa
      )
    ) {
      continue;
    }

    if (query.batches.length > 0) {
      if (!opp.graduationBatches) continue;
      const matchesBatch = query.batches.some((b) =>
        opp.graduationBatches?.includes(b)
      );
      if (!matchesBatch) continue;
    }

    if (query.education.length > 0) {
      if (!opp.education) continue;
      const eduText = opp.education.join(" ").toLowerCase();
      const matchesEdu = query.education.some((selected) => {
        if (eduText.includes("any graduate")) return true;
        const tokens = selected
          .toLowerCase()
          .split("/")
          .map((t) => t.trim())
          .filter(Boolean);
        return tokens.some((tok) => eduText.includes(tok));
      });
      if (!matchesEdu) continue;
    }

    if (query.branches.length > 0) {
      if (!opp.acceptedBranches || opp.acceptedBranches.length === 0) continue;
      const brText = opp.acceptedBranches.join(" ").toLowerCase();
      const matchesBranch = query.branches.some((b) => {
        if (brText.includes("all branches") || brText.includes("any branch")) {
          return true;
        }
        const tokens = b
          .toLowerCase()
          .split("/")
          .map((t) => t.trim())
          .filter(Boolean);
        return tokens.some((tok) => {
          if (tok.length <= 3) {
            const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            return new RegExp(`\\b${escaped}\\b`, "i").test(brText);
          }
          return brText.includes(tok);
        });
      });
      if (!matchesBranch) continue;
    }

    if (query.hasAcademicCriteria) {
      const hasCriteria = Boolean(
        opp.academicRequirements?.trim() || opp.backlogPolicy?.trim()
      );
      if (!hasCriteria) continue;
    }

    if (query.category && opp.categorySlug !== query.category) continue;

    if (minDateMs !== null) {
      const effectiveIso = opp.originalPostedAt ?? opp.firstDiscoveredAt;
      if (new Date(effectiveIso).getTime() < minDateMs) continue;
    }

    results.push({ opp, score });
  }

  return results;
}

function sortScoredOpportunities(
  items: Array<{ opp: Opportunity; score: number }>,
  sort: OpportunityQuery["sort"],
  hasQuery: boolean
): Opportunity[] {
  const copy = [...items];
  copy.sort((a, b) => {
    if (sort === "relevance" && hasQuery && b.score !== a.score) {
      return b.score - a.score;
    }
    if (sort === "verified") {
      return (
        new Date(b.opp.lastVerifiedAt).getTime() -
        new Date(a.opp.lastVerifiedAt).getTime()
      );
    }
    if (sort === "deadline") {
      if (!a.opp.applicationDeadline && !b.opp.applicationDeadline) return 0;
      if (!a.opp.applicationDeadline) return 1;
      if (!b.opp.applicationDeadline) return -1;
      return (
        new Date(a.opp.applicationDeadline).getTime() -
        new Date(b.opp.applicationDeadline).getTime()
      );
    }
    if (sort === "compensation_high") {
      const av = annualEquivalentBounds(a.opp).max ?? -1;
      const bv = annualEquivalentBounds(b.opp).max ?? -1;
      if (bv !== av) return bv - av;
    }
    return (
      new Date(b.opp.originalPostedAt ?? b.opp.firstDiscoveredAt).getTime() -
      new Date(a.opp.originalPostedAt ?? a.opp.firstDiscoveredAt).getTime()
    );
  });
  return copy.map((entry) => entry.opp);
}

function sortOpportunities(
  items: Opportunity[],
  sort: OpportunityQuery["sort"]
): Opportunity[] {
  return sortScoredOpportunities(
    items.map((opp) => ({ opp, score: 0 })),
    sort,
    false
  );
}

export function createSampleDataContext(): DataContext {
  return {
    mode: "sample",
    isSampleMode: true,
    opportunities: {
      async search(query) {
        const filtered = sortScoredOpportunities(
          filterOpportunities(query),
          query.sort,
          Boolean(query.q.trim())
        );
        const total = filtered.length;
        const totalPages = total === 0 ? 0 : Math.ceil(total / query.pageSize);
        const safePage = totalPages === 0 ? 1 : Math.min(query.page, totalPages);
        const start = (safePage - 1) * query.pageSize;
        const slice = filtered
          .slice(start, start + query.pageSize)
          .map(toCardView)
          .filter((item): item is OpportunityCardView => Boolean(item));

        return {
          items: slice,
          total,
          page: safePage,
          pageSize: query.pageSize,
          totalPages,
        };
      },

      async searchNearby(request) {
        // Drop city/state text filters so radius governs geographical match cleanly.
        const geoQuery: OpportunityQuery = {
          ...request.query,
          locations: [],
          states: [],
        };
        const nowMs = Date.now();
        const eligible = filterOpportunities(geoQuery)
          .map((e) => e.opp)
          .filter((opp) => {
            if (opp.status !== "published" && opp.status !== "closing_soon") {
              return false;
            }
            if (opp.applicationDeadline) {
              const dMs = new Date(opp.applicationDeadline).getTime();
              if (Number.isFinite(dMs) && dMs < nowMs) return false;
            }
            return true;
          });

        const nearbyEntries: Array<{
          opp: Opportunity;
          distanceKm: number;
          precision: LocationPrecisionLevel;
        }> = [];
        const remoteItems: Opportunity[] = [];
        let missingCoordsCount = 0;

        for (const opp of eligible) {
          if (opp.workMode === "remote") {
            remoteItems.push(opp);
            continue;
          }
          if (opp.workMode !== "on_site" && opp.workMode !== "hybrid") {
            continue;
          }
          const coords = SAMPLE_OPPORTUNITY_COORDINATES[opp.id];
          if (!coords) {
            missingCoordsCount += 1;
            continue;
          }
          const dist = haversineDistanceKm(
            { lat: request.lat, lon: request.lon },
            { lat: coords.lat, lon: coords.lon }
          );
          if (dist <= request.radiusKm) {
            nearbyEntries.push({
              opp,
              distanceKm: roundDistanceKm(dist),
              precision: coords.precisionLevel,
            });
          }
        }

        nearbyEntries.sort((a, b) => {
          if (request.sort === "deadline") {
            if (!a.opp.applicationDeadline && !b.opp.applicationDeadline) return 0;
            if (!a.opp.applicationDeadline) return 1;
            if (!b.opp.applicationDeadline) return -1;
            return (
              new Date(a.opp.applicationDeadline).getTime() -
              new Date(b.opp.applicationDeadline).getTime()
            );
          }
          if (request.sort === "compensation_high") {
            const av = annualEquivalentBounds(a.opp).max ?? -1;
            const bv = annualEquivalentBounds(b.opp).max ?? -1;
            if (bv !== av) return bv - av;
          }
          if (request.sort === "verified") {
            return (
              new Date(b.opp.lastVerifiedAt).getTime() -
              new Date(a.opp.lastVerifiedAt).getTime()
            );
          }
          if (request.sort === "recent") {
            return (
              new Date(b.opp.originalPostedAt ?? b.opp.firstDiscoveredAt).getTime() -
              new Date(a.opp.originalPostedAt ?? a.opp.firstDiscoveredAt).getTime()
            );
          }
          // Default: nearest distance first
          return a.distanceKm - b.distanceKm;
        });

        const totalNearby = nearbyEntries.length;
        const pageSize = Math.max(1, Math.min(request.pageSize, 50));
        const totalPages = totalNearby === 0 ? 0 : Math.ceil(totalNearby / pageSize);
        const safePage = totalPages === 0 ? 1 : Math.min(Math.max(1, request.page), totalPages);
        const start = (safePage - 1) * pageSize;

        const nearbyCards: OpportunityCardView[] = nearbyEntries
          .slice(start, start + pageSize)
          .map(({ opp, distanceKm, precision }): OpportunityCardView | null => {
            const card = toCardView(opp);
            return card
              ? { ...card, distanceKm, distancePrecision: precision }
              : null;
          })
          .filter((item): item is OpportunityCardView => Boolean(item));

        const remoteSorted = sortOpportunities(remoteItems, "recent");
        const remoteCards = remoteSorted
          .slice(0, Math.max(1, Math.min(request.remoteLimit ?? 12, 50)))
          .map(toCardView)
          .filter((item): item is OpportunityCardView => Boolean(item));

        return {
          nearby: {
            items: nearbyCards,
            total: totalNearby,
            page: safePage,
            pageSize,
            totalPages,
          },
          remote: {
            items: remoteCards,
            total: remoteSorted.length,
          },
          radiusKm: request.radiusKm,
          missingCoordsCount,
        };
      },

      async matchPersonalized(request) {
        const publicAll = SAMPLE_OPPORTUNITIES.filter(
          (o) => o.status === "published" || o.status === "closing_soon"
        );
        const filteredOpps = request.hasActiveSearchFilters
          ? filterOpportunities(request.query).map((x) => x.opp)
          : publicAll;

        const records: CatalogMatchRecord[] = filteredOpps
          .slice(0, MAX_FULL_DATABASE_MATCH_SCAN)
          .map((opp) => ({
            id: opp.id,
            title: opp.title,
            industry: companyById.get(opp.companyId)?.industry ?? null,
            categoryName: categoryBySlug.get(opp.categorySlug)?.name ?? null,
            locations: hydrateLocations(opp.locationSlugs),
            workMode: opp.workMode,
            employmentType: opp.employmentType,
            experienceBand: opp.experienceBand,
            minExperienceYears: opp.minExperienceYears,
            maxExperienceYears: opp.maxExperienceYears,
            education: opp.education,
            acceptedBranches: opp.acceptedBranches ?? null,
            graduationBatches: opp.graduationBatches,
            academicRequirements: opp.academicRequirements ?? null,
            backlogPolicy: opp.backlogPolicy ?? null,
            compensation: opp.compensation,
            requiredSkills: hydrateSkills(opp.requiredSkillSlugs),
            preferredSkills: hydrateSkills(opp.preferredSkillSlugs),
            firstDiscoveredAt: opp.firstDiscoveredAt,
            applicationDeadline: opp.applicationDeadline,
          }));

        const selection = runFullCatalogPersonalizedMatch({
          records,
          preferences: request.preferences,
          mode: request.mode,
          page: request.page,
          pageSize: request.pageSize,
          totalPublished: publicAll.length,
          hasActiveSearchFilters: request.hasActiveSearchFilters,
          truncated: filteredOpps.length > MAX_FULL_DATABASE_MATCH_SCAN,
        });

        const byId = new Map(filteredOpps.map((o) => [o.id, o]));
        const items = selection.pageIds
          .map((id) => byId.get(id))
          .filter((o): o is Opportunity => Boolean(o))
          .map(toCardView)
          .filter((c): c is OpportunityCardView => Boolean(c));

        return {
          items,
          evaluationsById: selection.evaluationsById,
          page: selection.page,
          pageSize: selection.pageSize,
          total: selection.summary.totalMatched,
          totalPages: selection.totalPages,
          summary: selection.summary,
        };
      },

      async getBySlug(slug) {
        const opportunity = SAMPLE_OPPORTUNITIES.find((o) => o.slug === slug);
        if (!opportunity) return null;
        const company = companyById.get(opportunity.companyId);
        if (!company) return null;

        const similarOpportunities = SAMPLE_OPPORTUNITIES.filter(
          (candidate) =>
            candidate.id !== opportunity.id &&
            (candidate.categorySlug === opportunity.categorySlug ||
              candidate.employmentType === opportunity.employmentType)
        )
          .slice(0, 3)
          .map(toCardView)
          .filter((item): item is OpportunityCardView => Boolean(item));

        const relatedEvents = SAMPLE_EVENTS.filter(
          (evt) => evt.opportunityId === opportunity.id
        )
          .map(toEventView)
          .filter((e): e is HiringEventView => Boolean(e));

        return {
          opportunity,
          company,
          category: categoryBySlug.get(opportunity.categorySlug) ?? null,
          locations: hydrateLocations(opportunity.locationSlugs),
          requiredSkills: hydrateSkills(opportunity.requiredSkillSlugs),
          preferredSkills: hydrateSkills(opportunity.preferredSkillSlugs),
          sourceReferences: hydrateReferences(opportunity.id),
          statusHistory: SAMPLE_STATUS_HISTORY.filter(
            (h) => h.opportunityId === opportunity.id
          ),
          relatedEvents,
          similarOpportunities,
        };
      },

      async getLatest(limit) {
        return sortOpportunities(SAMPLE_OPPORTUNITIES, "verified")
          .slice(0, limit)
          .map(toCardView)
          .filter((item): item is OpportunityCardView => Boolean(item));
      },

      async getRecentlyAdded(limit) {
        return sortOpportunities(SAMPLE_OPPORTUNITIES, "recent")
          .slice(0, limit)
          .map(toCardView)
          .filter((item): item is OpportunityCardView => Boolean(item));
      },

      async getUpcomingDeadlines(limit) {
        const nowMs = Date.now();
        return sortOpportunities(
          SAMPLE_OPPORTUNITIES.filter((o) => {
            if (o.status === "closed" || o.status === "expired" || o.status === "archived") {
              return false;
            }
            if (!o.applicationDeadline) return false;
            const dMs = new Date(o.applicationDeadline).getTime();
            return Number.isFinite(dMs) && dMs >= nowMs;
          }),
          "deadline"
        )
          .slice(0, limit)
          .map(toCardView)
          .filter((item): item is OpportunityCardView => Boolean(item));
      },

      async listAllSlugs() {
        return SAMPLE_OPPORTUNITIES.map((o) => o.slug);
      },
    },

    companies: {
      async list(params) {
        const q = params?.q?.trim().toLowerCase() ?? "";
        const sector = params?.sector?.trim() ?? "";

        return SAMPLE_COMPANIES.filter((company) => {
          if (sector && company.sector !== sector) return false;
          if (!q) return true;
          return `${company.name} ${company.industry} ${company.headquartersCity}`
            .toLowerCase()
            .includes(q);
        }).map((company): CompanyDirectoryItem => ({
          company,
          officeLocations: hydrateLocations(company.officeLocationSlugs),
          activeOpportunityCount: SAMPLE_OPPORTUNITIES.filter(
            (o) => o.companyId === company.id
          ).length,
          upcomingEventCount: SAMPLE_EVENTS.filter(
            (e) => e.companyId === company.id
          ).length,
          industries: [company.industry],
        }));
      },

      async getBySlug(slug) {
        const company = SAMPLE_COMPANIES.find((c) => c.slug === slug);
        if (!company) return null;

        const opportunities = SAMPLE_OPPORTUNITIES.filter(
          (o) => o.companyId === company.id
        )
          .map(toCardView)
          .filter((item): item is OpportunityCardView => Boolean(item));

        const upcomingEvents = SAMPLE_EVENTS.filter(
          (e) => e.companyId === company.id
        )
          .sort(
            (a, b) =>
              new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
          )
          .map(toEventView)
          .filter((e): e is HiringEventView => Boolean(e));

        return {
          company,
          officeLocations: hydrateLocations(company.officeLocationSlugs),
          opportunities,
          upcomingEvents,
        };
      },

      async getFeatured(limit) {
        const all = await this.list();
        return all.slice(0, limit);
      },

      async listAllSlugs() {
        return SAMPLE_COMPANIES.map((c) => c.slug);
      },
    },

    events: {
      async list(params) {
        return SAMPLE_EVENTS.filter((event) => {
          if (params?.eventType && event.eventType !== params.eventType) {
            return false;
          }
          if (params?.locationSlug && event.locationSlug !== params.locationSlug) {
            return false;
          }
          return true;
        })
          .sort(
            (a, b) =>
              new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
          )
          .map(toEventView)
          .filter((e): e is HiringEventView => Boolean(e));
      },

      async getUpcoming(limit) {
        const all = await this.list();
        return all.slice(0, limit);
      },
    },

    reference: {
      async getLocations() {
        return SAMPLE_LOCATIONS;
      },
      async getCategories() {
        return SAMPLE_CATEGORIES;
      },
      async getSources() {
        return SAMPLE_SOURCES;
      },
      async getSkills() {
        return SAMPLE_SKILLS;
      },
    },
  };
}
