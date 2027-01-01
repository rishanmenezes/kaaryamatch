import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabasePublicServerClient } from "@/lib/supabase/server";
import { createEmptyDataContext } from "@/lib/repositories/empty-adapter";
import type { DataContext } from "@/lib/repositories/types";
import {
  MAX_FULL_DATABASE_MATCH_SCAN,
  runFullCatalogPersonalizedMatch,
  type CatalogMatchRecord,
} from "@/lib/candidate/catalog-matcher";
import type { OpportunityQuery } from "@/lib/filters";
import type {
  Category,
  Company,
  CompanyDirectoryItem,
  CompensationKind,
  CompensationPeriod,
  EmploymentType,
  ExperienceBand,
  HiringEvent,
  HiringEventType,
  HiringEventView,
  HydratedSourceReference,
  JobSource,
  Location,
  Opportunity,
  OpportunityCardView,
  OpportunityStatus,
  OpportunityStatusHistory,
  SectorType,
  Skill,
  SourceAccessMethod,
  WorkMode,
} from "@/types/domain";

const PUBLIC_STATUSES: OpportunityStatus[] = [
  "published",
  "closing_soon",
  "closed",
];

interface RawLocationRow {
  id: string;
  slug: string;
  city: string;
  state: string;
  country: string;
  region: string;
  is_remote_proxy: boolean;
}

interface RawCategoryRow {
  id: string;
  slug: string;
  name: string;
  description: string;
}

interface RawSkillRow {
  id: string;
  slug: string;
  name: string;
  domain: string;
}

interface RawJobSourceRow {
  id: string;
  slug: string;
  name: string;
  access_method: SourceAccessMethod;
  website_url: string;
  attribution_label: string;
  terms_reference_url: string | null;
  is_active: boolean;
}

interface RawCompanyRow {
  id: string;
  slug: string;
  name: string;
  sector: SectorType;
  industry: string;
  description: string;
  headquarters_city: string;
  headquarters_state: string;
  company_size_label: string | null;
  logo_url: string | null;
  careers_url: string | null;
  website_url: string | null;
  is_verified: boolean;
  company_locations?: { locations: RawLocationRow | null }[];
}

interface RawSourceRefRow {
  id: string;
  opportunity_id: string;
  source_id: string;
  external_job_id: string | null;
  source_url: string;
  application_url: string;
  is_primary: boolean;
  source_posted_at: string | null;
  notes?: string | null;
  discovered_at: string;
  last_verified_at: string;
  job_sources: RawJobSourceRow | null;
}

interface RawOpportunityRow {
  id: string;
  slug: string;
  company_id: string;
  category_id: string | null;
  title: string;
  summary: string;
  description_paragraphs: string[];
  responsibilities: string[];
  education: string[] | null;
  accepted_branches: string[] | null;
  graduation_batches: number[] | null;
  academic_requirements: string | null;
  backlog_policy: string | null;
  eligibility_notes: string[] | null;
  experience_band: ExperienceBand;
  min_experience_years: number | null;
  max_experience_years: number | null;
  compensation_kind: Opportunity["compensation"]["kind"];
  compensation_currency: string;
  compensation_min: number | null;
  compensation_max: number | null;
  fixed_pay_inr: number | null;
  variable_pay_inr: number | null;
  compensation_period: Opportunity["compensation"]["period"];
  compensation_notes: string | null;
  work_mode: WorkMode;
  employment_type: EmploymentType;
  status: OpportunityStatus;
  application_deadline: string | null;
  original_posted_at: string | null;
  application_instructions: string[];
  official_application_url: string | null;
  vacancy_count: number | null;
  first_discovered_at: string;
  last_verified_at: string;
  needs_reverification: boolean | null;
  verification_notes?: string | null;
  companies: RawCompanyRow | null;
  categories: RawCategoryRow | null;
  opportunity_locations?: { locations: RawLocationRow | null }[];
  opportunity_skills?: {
    requirement_level: "required" | "preferred";
    skills: RawSkillRow | null;
  }[];
  source_references?: RawSourceRefRow[];
}

interface RawEventRow {
  id: string;
  slug: string;
  title: string;
  company_id: string;
  opportunity_id: string | null;
  event_type: HiringEventType;
  location_id: string;
  venue_details: string | null;
  starts_at: string;
  ends_at: string | null;
  registration_url: string | null;
  notes: string | null;
  companies: Pick<
    RawCompanyRow,
    "id" | "slug" | "name" | "industry" | "sector"
  > | null;
  locations: RawLocationRow | null;
  opportunities: Pick<
    RawOpportunityRow,
    "id" | "slug" | "title" | "employment_type" | "status"
  > | null;
}

const OPPORTUNITY_MATCH_SELECT = `
  id, status, title, work_mode, employment_type, experience_band,
  min_experience_years, max_experience_years, education, accepted_branches,
  graduation_batches, academic_requirements, backlog_policy,
  compensation_kind, compensation_currency, compensation_min, compensation_max,
  compensation_period, compensation_notes, application_deadline, first_discovered_at,
  companies ( industry ),
  categories ( name ),
  opportunity_locations ( locations ( id, slug, city, state, country, region, is_remote_proxy ) ),
  opportunity_skills ( requirement_level, skills ( id, slug, name, domain ) )
`;

interface RawMatchOpportunityRow {
  id: string;
  status: OpportunityStatus;
  title: string;
  work_mode: WorkMode;
  employment_type: EmploymentType;
  experience_band: ExperienceBand;
  min_experience_years: number | null;
  max_experience_years: number | null;
  education: string[] | null;
  accepted_branches: string[] | null;
  graduation_batches: number[] | null;
  academic_requirements: string | null;
  backlog_policy: string | null;
  compensation_kind: CompensationKind;
  compensation_min: number | null;
  compensation_max: number | null;
  compensation_period: CompensationPeriod | null;
  compensation_notes: string | null;
  application_deadline: string | null;
  first_discovered_at: string;
  companies: { industry: string } | null;
  categories: { name: string } | null;
  opportunity_locations: Array<{ locations: RawLocationRow | null }> | null;
  opportunity_skills: Array<{
    requirement_level: "required" | "preferred";
    skills: RawSkillRow | null;
  }> | null;
}

function mapRowToCatalogMatchRecord(row: RawMatchOpportunityRow): CatalogMatchRecord {
  const locations = (row.opportunity_locations ?? [])
    .map((j) => j.locations)
    .filter((l): l is RawLocationRow => Boolean(l))
    .map(mapLocation);

  const requiredSkills = (row.opportunity_skills ?? [])
    .filter((j) => j.requirement_level === "required" && j.skills)
    .map((j) => mapSkill(j.skills!));

  const preferredSkills = (row.opportunity_skills ?? [])
    .filter((j) => j.requirement_level === "preferred" && j.skills)
    .map((j) => mapSkill(j.skills!));

  return {
    id: row.id,
    status: row.status,
    title: row.title,
    industry: row.companies?.industry ?? null,
    categoryName: row.categories?.name ?? null,
    locations,
    workMode: row.work_mode,
    employmentType: row.employment_type,
    experienceBand: row.experience_band,
    minExperienceYears: row.min_experience_years,
    maxExperienceYears: row.max_experience_years,
    education: row.education,
    acceptedBranches: row.accepted_branches,
    graduationBatches: row.graduation_batches,
    academicRequirements: row.academic_requirements,
    backlogPolicy: row.backlog_policy,
    compensation: {
      kind: row.compensation_kind,
      currency: "INR",
      minAmount: row.compensation_min,
      maxAmount: row.compensation_max,
      period: row.compensation_period,
      notes: row.compensation_notes,
    },
    requiredSkills,
    preferredSkills,
    firstDiscoveredAt: row.first_discovered_at,
    applicationDeadline: row.application_deadline,
  };
}

const OPPORTUNITY_SELECT = `
  id, slug, company_id, category_id, title, summary,
  description_paragraphs, responsibilities, education, accepted_branches,
  graduation_batches, academic_requirements, backlog_policy, eligibility_notes,
  experience_band, min_experience_years, max_experience_years,
  compensation_kind, compensation_currency, compensation_min, compensation_max,
  fixed_pay_inr, variable_pay_inr, compensation_period, compensation_notes,
  work_mode, employment_type, status, application_deadline, original_posted_at,
  application_instructions, official_application_url, vacancy_count,
  first_discovered_at, last_verified_at, needs_reverification,
  companies (
    id, slug, name, sector, industry, description,
    headquarters_city, headquarters_state, company_size_label,
    logo_url, careers_url, website_url, is_verified
  ),
  categories ( id, slug, name, description ),
  opportunity_locations ( locations ( id, slug, city, state, country, region, is_remote_proxy ) ),
  opportunity_skills ( requirement_level, skills ( id, slug, name, domain ) ),
  source_references (
    id, opportunity_id, source_id, external_job_id, source_url, application_url,
    is_primary, source_posted_at, discovered_at, last_verified_at,
    job_sources ( id, slug, name, access_method, website_url, attribution_label, terms_reference_url, is_active )
  )
`;

function mapLocation(row: RawLocationRow): Location {
  return {
    id: row.id,
    slug: row.slug,
    city: row.city,
    state: row.state,
    country: "IN",
    region: row.region as Location["region"],
    isRemoteProxy: row.is_remote_proxy,
  };
}

function mapCategory(row: RawCategoryRow): Category {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
  };
}

function mapSkill(row: RawSkillRow): Skill {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    domain: row.domain,
  };
}

function mapSource(row: RawJobSourceRow): JobSource {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    accessMethod: row.access_method,
    websiteUrl: row.website_url,
    attributionLabel: row.attribution_label,
    termsReferenceUrl: row.terms_reference_url,
    isActive: row.is_active,
  };
}

function mapCompany(row: RawCompanyRow): { company: Company; offices: Location[] } {
  const offices = (row.company_locations ?? [])
    .map((join) => join.locations)
    .filter((loc): loc is RawLocationRow => Boolean(loc))
    .map(mapLocation);

  return {
    company: {
      id: row.id,
      slug: row.slug,
      name: row.name,
      sector: row.sector,
      industry: row.industry,
      description: row.description,
      headquartersCity: row.headquarters_city,
      headquartersState: row.headquarters_state,
      officeLocationSlugs: offices.map((o) => o.slug),
      companySizeLabel: row.company_size_label,
      logoUrl: row.logo_url,
      careersUrl: row.careers_url,
      websiteUrl: row.website_url,
      isVerified: row.is_verified,
    },
    offices,
  };
}

function mapSourceRefs(rows: RawSourceRefRow[] | undefined): HydratedSourceReference[] {
  return (rows ?? [])
    .filter((ref): ref is RawSourceRefRow & { job_sources: RawJobSourceRow } =>
      Boolean(ref.job_sources)
    )
    .map((ref) => ({
      id: ref.id,
      opportunityId: ref.opportunity_id,
      sourceId: ref.source_id,
      externalJobId: ref.external_job_id,
      sourceUrl: ref.source_url,
      applicationUrl: ref.application_url,
      isPrimary: ref.is_primary,
      sourcePostedAt: ref.source_posted_at,
      notes: null, // Internal admin notes are never exposed publicly.
      discoveredAt: ref.discovered_at,
      lastVerifiedAt: ref.last_verified_at,
      source: mapSource(ref.job_sources),
    }))
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
}

function mapOpportunityRow(row: RawOpportunityRow): OpportunityCardView | null {
  if (!row.companies) return null;

  const locations = (row.opportunity_locations ?? [])
    .map((j) => j.locations)
    .filter((l): l is RawLocationRow => Boolean(l))
    .map(mapLocation);

  const requiredSkills = (row.opportunity_skills ?? [])
    .filter((j) => j.requirement_level === "required" && j.skills)
    .map((j) => mapSkill(j.skills!));

  const preferredSkills = (row.opportunity_skills ?? [])
    .filter((j) => j.requirement_level === "preferred" && j.skills)
    .map((j) => mapSkill(j.skills!));

  const refs = mapSourceRefs(row.source_references);
  const primarySource = refs.find((r) => r.isPrimary) ?? refs[0] ?? null;

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    company: {
      id: row.companies.id,
      slug: row.companies.slug,
      name: row.companies.name,
      industry: row.companies.industry,
      sector: row.companies.sector,
      logoUrl: row.companies.logo_url,
      isVerified: row.companies.is_verified,
    },
    category: row.categories ? mapCategory(row.categories) : null,
    locations,
    workMode: row.work_mode,
    employmentType: row.employment_type,
    experienceBand: row.experience_band,
    minExperienceYears: row.min_experience_years,
    maxExperienceYears: row.max_experience_years,
    graduationBatches: row.graduation_batches,
    education: row.education,
    acceptedBranches: row.accepted_branches,
    academicRequirements: row.academic_requirements,
    backlogPolicy: row.backlog_policy,
    compensation: {
      kind: row.compensation_kind,
      currency: "INR",
      minAmount: row.compensation_min,
      maxAmount: row.compensation_max,
      fixedPayInr: row.fixed_pay_inr,
      variablePayInr: row.variable_pay_inr,
      period: row.compensation_period,
      notes: row.compensation_notes,
    },
    requiredSkills,
    preferredSkills,
    status: row.status,
    applicationDeadline: row.application_deadline,
    originalPostedAt: row.original_posted_at,
    firstDiscoveredAt: row.first_discovered_at,
    lastVerifiedAt: row.last_verified_at,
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
    officialApplicationUrl: row.official_application_url,
    needsReverification: Boolean(row.needs_reverification),
  };
}

function mapFullOpportunity(row: RawOpportunityRow): Opportunity {
  const locations = (row.opportunity_locations ?? [])
    .map((j) => j.locations)
    .filter((l): l is RawLocationRow => Boolean(l));
  const reqSkills = (row.opportunity_skills ?? [])
    .filter((j) => j.requirement_level === "required" && j.skills)
    .map((j) => j.skills!.slug);
  const prefSkills = (row.opportunity_skills ?? [])
    .filter((j) => j.requirement_level === "preferred" && j.skills)
    .map((j) => j.skills!.slug);

  return {
    id: row.id,
    slug: row.slug,
    companyId: row.company_id,
    title: row.title,
    summary: row.summary,
    description: row.description_paragraphs ?? [],
    responsibilities: row.responsibilities ?? [],
    requiredSkillSlugs: reqSkills,
    preferredSkillSlugs: prefSkills,
    education: row.education,
    acceptedBranches: row.accepted_branches,
    graduationBatches: row.graduation_batches,
    academicRequirements: row.academic_requirements,
    backlogPolicy: row.backlog_policy,
    eligibilityNotes: row.eligibility_notes,
    experienceBand: row.experience_band,
    minExperienceYears: row.min_experience_years,
    maxExperienceYears: row.max_experience_years,
    compensation: {
      kind: row.compensation_kind,
      currency: "INR",
      minAmount: row.compensation_min,
      maxAmount: row.compensation_max,
      fixedPayInr: row.fixed_pay_inr,
      variablePayInr: row.variable_pay_inr,
      period: row.compensation_period,
      notes: row.compensation_notes,
    },
    locationSlugs: locations.map((l) => l.slug),
    workMode: row.work_mode,
    employmentType: row.employment_type,
    categorySlug: row.categories?.slug ?? "",
    status: row.status,
    applicationDeadline: row.application_deadline,
    originalPostedAt: row.original_posted_at,
    applicationInstructions: row.application_instructions ?? [],
    officialApplicationUrl: row.official_application_url,
    vacancyCount: row.vacancy_count,
    firstDiscoveredAt: row.first_discovered_at,
    lastVerifiedAt: row.last_verified_at,
    needsReverification: Boolean(row.needs_reverification),
    verificationNotes: null, // Internal admin notes are never exposed publicly.
  };
}

function mapEventRow(row: RawEventRow): HiringEventView | null {
  if (!row.companies) return null;
  const event: HiringEvent = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    companyId: row.company_id,
    opportunityId: row.opportunity_id,
    eventType: row.event_type,
    locationSlug: row.locations?.slug ?? "",
    venueDetails: row.venue_details,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    registrationUrl: row.registration_url,
    notes: row.notes,
  };

  const oppVisible =
    row.opportunities && PUBLIC_STATUSES.includes(row.opportunities.status);

  return {
    event,
    company: {
      id: row.companies.id,
      slug: row.companies.slug,
      name: row.companies.name,
      industry: row.companies.industry,
      sector: row.companies.sector,
    },
    location: row.locations ? mapLocation(row.locations) : null,
    opportunity: oppVisible && row.opportunities
      ? {
          id: row.opportunities.id,
          slug: row.opportunities.slug,
          title: row.opportunities.title,
          employmentType: row.opportunities.employment_type,
        }
      : null,
  };
}

async function fetchPublicOpportunities(
  client: SupabaseClient,
  options?: {
    ids?: string[];
    employmentTypes?: EmploymentType[];
    sort?: OpportunityQuery["sort"];
    requireDeadline?: boolean;
    activeOnly?: boolean;
    limit?: number;
  }
): Promise<OpportunityCardView[]> {
  if (options?.ids && options.ids.length === 0) {
    return [];
  }

  let req = client
    .from("opportunities")
    .select(OPPORTUNITY_SELECT)
    .in(
      "status",
      options?.activeOnly ? ["published", "closing_soon"] : PUBLIC_STATUSES
    );

  if (options?.ids && options.ids.length > 0) {
    req = req.in("id", options.ids);
  }

  if (options?.employmentTypes && options.employmentTypes.length > 0) {
    req = req.in("employment_type", options.employmentTypes);
  }

  if (options?.requireDeadline) {
    req = req
      .not("application_deadline", "is", null)
      .gte("application_deadline", new Date().toISOString());
  }

  if (!options?.ids) {
    switch (options?.sort) {
      case "verified":
        req = req.order("last_verified_at", { ascending: false });
        break;
      case "deadline":
        req = req.order("application_deadline", {
          ascending: true,
          nullsFirst: false,
        });
        break;
      case "recent":
      default:
        req = req.order("first_discovered_at", { ascending: false });
        break;
    }
  }

  if (options?.limit) {
    req = req.limit(options.limit);
  } else if (!options?.ids) {
    req = req.limit(50);
  }

  const { data, error } = await req;
  if (error || !data) {
    if (error) console.error("Supabase public opportunity read error:", error.code);
    return [];
  }

  const mapped = (data as unknown as RawOpportunityRow[])
    .map(mapOpportunityRow)
    .filter((item): item is OpportunityCardView => Boolean(item));

  if (options?.ids) {
    const orderMap = new Map(options.ids.map((id, idx) => [id, idx]));
    return mapped.sort(
      (a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999)
    );
  }

  return mapped;
}

/**
 * Real Supabase PostgreSQL repository adapter scoped strictly to anonymous
 * read-only RLS policies. Fails closed to empty results if unconfigured or
 * if a database query fails.
 */
export function createSupabaseDataContext(): DataContext {
  const client = createSupabasePublicServerClient();
  if (!client) {
    return createEmptyDataContext();
  }

  return {
    mode: "supabase",

    opportunities: {
      async search(query) {
        const pageSize = Math.max(1, Math.min(query.pageSize, 50));
        const requestedPage = Math.max(1, query.page);
        const rpcArgs = {
          p_q: query.q.trim() || null,
          p_locations: query.locations.length > 0 ? query.locations : null,
          p_states: query.states.length > 0 ? query.states : null,
          p_sources: query.sources.length > 0 ? query.sources : null,
          p_employment_types:
            query.employmentTypes.length > 0 ? query.employmentTypes : null,
          p_experience: query.experience || null,
          p_work_modes: query.workModes.length > 0 ? query.workModes : null,
          p_compensation: query.compensation || "any",
          p_ctc_min_lpa: query.ctcMinLpa,
          p_ctc_max_lpa: query.ctcMaxLpa,
          p_batches: query.batches.length > 0 ? query.batches : null,
          p_education: query.education.length > 0 ? query.education : null,
          p_branches: query.branches.length > 0 ? query.branches : null,
          p_has_academic_criteria: query.hasAcademicCriteria ? true : null,
          p_category: query.category || null,
          p_posted_within: query.postedWithin || null,
          p_sort: query.sort || (query.q.trim() ? "relevance" : "recent"),
          p_limit: pageSize,
          p_offset: (requestedPage - 1) * pageSize,
        };

        const { data: rpcRows, error: rpcError } = await client.rpc(
          "search_public_opportunities",
          rpcArgs
        );

        if (rpcError) {
          console.error(
            "Supabase search_public_opportunities error:",
            rpcError.code
          );
          return {
            items: [],
            total: 0,
            page: 1,
            pageSize,
            totalPages: 0,
          };
        }

        let rows = (rpcRows ?? []) as Array<{
          id: string;
          total_count: number | string;
          relevance_score: number;
        }>;
        let safePage = requestedPage;
        const total =
          rows.length > 0 ? Number(rows[0]?.total_count ?? 0) : 0;

        // Handle out-of-range page parameter cleanly by snapping to page 1.
        if (rows.length === 0 && requestedPage > 1) {
          const retry = await client.rpc("search_public_opportunities", {
            ...rpcArgs,
            p_offset: 0,
          });
          const retryRows = (retry.data ?? []) as typeof rows;
          if (!retry.error && retryRows.length > 0) {
            rows = retryRows;
            safePage = 1;
          }
        }

        const effectiveTotal =
          rows.length > 0 ? Number(rows[0]?.total_count ?? total) : 0;
        const totalPages =
          effectiveTotal === 0 ? 0 : Math.ceil(effectiveTotal / pageSize);
        const ids = rows.map((r) => r.id);

        const items = await fetchPublicOpportunities(client, { ids });

        return {
          items,
          total: effectiveTotal,
          page: totalPages === 0 ? 1 : safePage,
          pageSize,
          totalPages,
        };
      },

      async searchNearby(request) {
        const pageSize = Math.max(1, Math.min(request.pageSize, 50));
        const requestedPage = Math.max(1, request.page);
        const remoteLimit = Math.max(1, Math.min(request.remoteLimit ?? 12, 50));

        const { data: rpcRows, error: rpcError } = await client.rpc(
          "search_nearby_opportunities",
          {
            p_lat: request.lat,
            p_lon: request.lon,
            p_radius_km: request.radiusKm,
            p_q: request.query.q.trim() || null,
            p_sources: request.query.sources.length > 0 ? request.query.sources : null,
            p_employment_types:
              request.query.employmentTypes.length > 0
                ? request.query.employmentTypes
                : null,
            p_experience: request.query.experience || null,
            p_work_modes:
              request.query.workModes.length > 0 ? request.query.workModes : null,
            p_compensation: request.query.compensation || "any",
            p_ctc_min_lpa: request.query.ctcMinLpa,
            p_ctc_max_lpa: request.query.ctcMaxLpa,
            p_batches: request.query.batches.length > 0 ? request.query.batches : null,
            p_education: request.query.education.length > 0 ? request.query.education : null,
            p_branches: request.query.branches.length > 0 ? request.query.branches : null,
            p_has_academic_criteria: request.query.hasAcademicCriteria ? true : null,
            p_category: request.query.category || null,
            p_posted_within: request.query.postedWithin || null,
            p_sort: request.sort || "distance",
            p_limit: pageSize,
            p_offset: (requestedPage - 1) * pageSize,
            p_remote_limit: remoteLimit,
          }
        );

        if (rpcError) {
          // Graceful fallback if the nearby-location SQL migration is pending:
          // never log coordinates, keep Remote India search working via existing RPC.
          const isMissingRpc =
            rpcError.code === "PGRST202" || rpcError.code === "42883";
          if (!isMissingRpc) {
            console.error("Supabase search_nearby_opportunities error:", rpcError.code);
          }

          const remoteOnly = await this.search({
            ...request.query,
            locations: [],
            states: [],
            workModes: ["remote"],
            page: 1,
            pageSize: remoteLimit,
          });

          return {
            nearby: {
              items: [],
              total: 0,
              page: 1,
              pageSize,
              totalPages: 0,
            },
            remote: {
              items: remoteOnly.items,
              total: remoteOnly.total,
            },
            radiusKm: request.radiusKm,
            missingCoordsCount: 0,
            unavailableReason: isMissingRpc
              ? "Nearby distance search is not available yet. Use city search meanwhile; remote opportunities across India are still shown below."
              : "Nearby distance search is temporarily unavailable. Use city search meanwhile.",
          };
        }

        const rows = (rpcRows ?? []) as Array<{
          id: string;
          match_group: "nearby" | "remote_india";
          distance_km: number | string | null;
          distance_precision: OpportunityCardView["distancePrecision"];
          total_nearby: number | string;
          total_remote: number | string;
          missing_coords_count: number | string;
        }>;

        const nearbyRows = rows.filter((r) => r.match_group === "nearby");
        const remoteRows = rows.filter((r) => r.match_group === "remote_india");

        const totalNearby = rows.length > 0 ? Number(rows[0]?.total_nearby ?? 0) : 0;
        const totalRemote = rows.length > 0 ? Number(rows[0]?.total_remote ?? 0) : 0;
        const missingCoordsCount =
          rows.length > 0 ? Number(rows[0]?.missing_coords_count ?? 0) : 0;

        const allIds = [...nearbyRows, ...remoteRows].map((r) => r.id);
        const hydrated = await fetchPublicOpportunities(client, { ids: allIds });
        const byId = new Map(hydrated.map((item) => [item.id, item]));

        const nearbyItems: OpportunityCardView[] = nearbyRows
          .map((r): OpportunityCardView | null => {
            const card = byId.get(r.id);
            if (!card) return null;
            return {
              ...card,
              distanceKm:
                r.distance_km !== null && r.distance_km !== undefined
                  ? Number(r.distance_km)
                  : null,
              distancePrecision: r.distance_precision ?? null,
            };
          })
          .filter((item): item is OpportunityCardView => Boolean(item));

        const remoteItems = remoteRows
          .map((r) => byId.get(r.id) ?? null)
          .filter((item): item is OpportunityCardView => Boolean(item));

        const totalPages =
          totalNearby === 0 ? 0 : Math.ceil(totalNearby / pageSize);

        return {
          nearby: {
            items: nearbyItems,
            total: totalNearby,
            page: totalPages === 0 ? 1 : Math.min(requestedPage, totalPages),
            pageSize,
            totalPages,
          },
          remote: {
            items: remoteItems,
            total: totalRemote,
          },
          radiusKm: request.radiusKm,
          missingCoordsCount,
        };
      },

      async matchPersonalized(request) {
        const CHUNK_SIZE = 100;
        // Postgres search_public_opportunities clamps p_limit to 50 rows per call.
        const RPC_CHUNK_SIZE = 50;
        const pageSize = Math.max(1, Math.min(24, request.pageSize || 8));

        // Start the independent count read before the catalog scan/RPC.
        const publishedCountPromise = client
          .from("opportunities")
          .select("id", { count: "exact", head: true })
          .in("status", PUBLIC_STATUSES)
          .then(({ count, error }) => {
            if (error) {
              console.error("Supabase match published-count error:", error.code);
            }
            return { total: count ?? 0, failed: Boolean(error) };
          });

        const records: CatalogMatchRecord[] = [];
        let truncated = false;
        let totalPublished = 0;

        if (request.hasActiveSearchFilters) {
          // Stage 1A: Reuse search_public_opportunities RPC in 50-row chunks to match RPC clamp
          const matchedIds: string[] = [];
          let totalMatchingFilter = 0;

          for (
            let offset = 0;
            offset < MAX_FULL_DATABASE_MATCH_SCAN;
            offset += RPC_CHUNK_SIZE
          ) {
            const { data: rpcRows, error: rpcError } = await client.rpc(
              "search_public_opportunities",
              {
                p_q: request.query.q.trim() || null,
                p_locations: request.query.locations.length > 0 ? request.query.locations : null,
                p_states: request.query.states.length > 0 ? request.query.states : null,
                p_sources: request.query.sources.length > 0 ? request.query.sources : null,
                p_employment_types:
                  request.query.employmentTypes.length > 0 ? request.query.employmentTypes : null,
                p_experience: request.query.experience || null,
                p_work_modes: request.query.workModes.length > 0 ? request.query.workModes : null,
                p_compensation: request.query.compensation || "any",
                p_ctc_min_lpa: request.query.ctcMinLpa,
                p_ctc_max_lpa: request.query.ctcMaxLpa,
                p_batches: request.query.batches.length > 0 ? request.query.batches : null,
                p_education: request.query.education.length > 0 ? request.query.education : null,
                p_branches: request.query.branches.length > 0 ? request.query.branches : null,
                p_has_academic_criteria: request.query.hasAcademicCriteria ? true : null,
                p_category: request.query.category || null,
                p_posted_within: request.query.postedWithin || null,
                p_sort: "recent",
                p_limit: RPC_CHUNK_SIZE,
                p_offset: offset,
              }
            );
            if (rpcError || !rpcRows) {
              if (rpcError) {
                console.error("Supabase matchPersonalized RPC error:", rpcError.code);
              }
              break;
            }
            const rows = rpcRows as Array<{ id: string; total_count: number }>;
            if (rows.length === 0) break;
            if (offset === 0) totalMatchingFilter = Number(rows[0]?.total_count ?? 0);
            matchedIds.push(...rows.map((r) => r.id));
            if (rows.length < RPC_CHUNK_SIZE || matchedIds.length >= totalMatchingFilter) break;
          }

          truncated = totalMatchingFilter > matchedIds.length;
          const countResult = await publishedCountPromise;
          totalPublished = countResult.total;
          truncated = truncated || countResult.failed;

          // Fetch compact eligibility projection only for matched IDs (no prose/notes/refs)
          for (let i = 0; i < matchedIds.length; i += CHUNK_SIZE) {
            const sliceIds = matchedIds.slice(i, i + CHUNK_SIZE);
            const { data, error } = await client
              .from("opportunities")
              .select(OPPORTUNITY_MATCH_SELECT)
              .in("status", PUBLIC_STATUSES)
              .in("id", sliceIds);
            if (error || !data) {
              truncated = true;
              break;
            }
            records.push(
              ...(data as unknown as RawMatchOpportunityRow[]).map(mapRowToCatalogMatchRecord)
            );
          }
        } else {
          // Stage 1B: Fetch the first page alongside the exact count, then scan
          // only the remaining chunks needed, up to the full-database cap.
          const firstChunkPromise = client
            .from("opportunities")
            .select(OPPORTUNITY_MATCH_SELECT)
            .in("status", PUBLIC_STATUSES)
            .order("first_discovered_at", { ascending: false })
            .order("id", { ascending: false })
            .range(0, CHUNK_SIZE - 1);
          const [countResult, firstChunk] = await Promise.all([
            publishedCountPromise,
            firstChunkPromise,
          ]);
          totalPublished = countResult.total;
          let scanFailed = countResult.failed;

          if (firstChunk.error || !firstChunk.data) {
            if (firstChunk.error) {
              console.error("Supabase match catalog read error:", firstChunk.error.code);
            }
            scanFailed = true;
          } else {
            const firstRows = firstChunk.data as unknown as RawMatchOpportunityRow[];
            records.push(...firstRows.map(mapRowToCatalogMatchRecord));

            const scanLimit = Math.min(totalPublished, MAX_FULL_DATABASE_MATCH_SCAN);
            const offsets: number[] = [];
            for (
              let offset = CHUNK_SIZE;
              firstRows.length === CHUNK_SIZE && offset < scanLimit;
              offset += CHUNK_SIZE
            ) {
              offsets.push(offset);
            }

            const remainingChunks = await Promise.all(
              offsets.map(async (offset) =>
                client
                  .from("opportunities")
                  .select(OPPORTUNITY_MATCH_SELECT)
                  .in("status", PUBLIC_STATUSES)
                  .order("first_discovered_at", { ascending: false })
                  .order("id", { ascending: false })
                  .range(offset, offset + CHUNK_SIZE - 1)
              )
            );

            for (const chunk of remainingChunks) {
              if (chunk.error || !chunk.data) {
                if (chunk.error) {
                  console.error("Supabase match catalog read error:", chunk.error.code);
                }
                scanFailed = true;
                continue;
              }
              const rows = chunk.data as unknown as RawMatchOpportunityRow[];
              records.push(...rows.map(mapRowToCatalogMatchRecord));
            }
          }

          truncated =
            scanFailed ||
            totalPublished > records.length ||
            totalPublished > MAX_FULL_DATABASE_MATCH_SCAN;
        }

        // Ephemeral in-memory evaluation (never persisted, never logged, never sent to AI)
        const selection = runFullCatalogPersonalizedMatch({
          records,
          preferences: request.preferences,
          mode: request.mode,
          page: request.page,
          pageSize,
          totalPublished,
          hasActiveSearchFilters: request.hasActiveSearchFilters,
          truncated,
        });

        // Stage 2: Hydrate full card view strictly for the current page IDs
        const items = await fetchPublicOpportunities(client, { ids: selection.pageIds });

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
        const { data, error } = await client
          .from("opportunities")
          .select(OPPORTUNITY_SELECT)
          .eq("slug", slug)
          .in("status", PUBLIC_STATUSES)
          .maybeSingle();

        if (error || !data) {
          if (error) console.error("Supabase getBySlug error:", error.code);
          return null;
        }

        const row = data as unknown as RawOpportunityRow;
        if (!row.companies) return null;

        const opportunity = mapFullOpportunity(row);
        const { company } = mapCompany(row.companies);

        const locations = (row.opportunity_locations ?? [])
          .map((j) => j.locations)
          .filter((l): l is RawLocationRow => Boolean(l))
          .map(mapLocation);

        const requiredSkills = (row.opportunity_skills ?? [])
          .filter((j) => j.requirement_level === "required" && j.skills)
          .map((j) => mapSkill(j.skills!));

        const preferredSkills = (row.opportunity_skills ?? [])
          .filter((j) => j.requirement_level === "preferred" && j.skills)
          .map((j) => mapSkill(j.skills!));

        const [timelineRes, eventsRes, similarRaw] = await Promise.all([
          client.rpc("get_public_status_timeline", {
            p_opportunity_id: row.id,
          }),
          client
            .from("hiring_events")
            .select(
              `id, slug, title, company_id, opportunity_id, event_type, location_id,
               venue_details, starts_at, ends_at, registration_url, notes,
               companies ( id, slug, name, industry, sector ),
               locations ( id, slug, city, state, country, region, is_remote_proxy ),
               opportunities ( id, slug, title, employment_type, status )`
            )
            .eq("opportunity_id", row.id)
            .order("starts_at", { ascending: true }),
          fetchPublicOpportunities(client, {
            employmentTypes: [opportunity.employmentType],
            sort: "verified",
            limit: 4,
          }),
        ]);

        const statusHistory: OpportunityStatusHistory[] = (
          (timelineRes.data ?? []) as Array<{
            id: string;
            opportunity_id: string;
            from_status: OpportunityStatus | null;
            to_status: OpportunityStatus;
            changed_at: string;
          }>
        ).map((entry) => ({
          id: entry.id,
          opportunityId: entry.opportunity_id,
          fromStatus: entry.from_status,
          toStatus: entry.to_status,
          reason: null, // Internal admin notes are never exposed publicly.
          changedAt: entry.changed_at,
          changedByAdminId: null,
        }));

        const relatedEvents = ((eventsRes.data ?? []) as unknown as RawEventRow[])
          .map(mapEventRow)
          .filter((e): e is HiringEventView => Boolean(e));

        const similarOpportunities = similarRaw
          .filter((cand) => cand.id !== opportunity.id)
          .slice(0, 3);

        return {
          opportunity,
          company,
          category: row.categories ? mapCategory(row.categories) : null,
          locations,
          requiredSkills,
          preferredSkills,
          sourceReferences: mapSourceRefs(row.source_references),
          statusHistory,
          relatedEvents,
          similarOpportunities,
        };
      },

      async getLatest(limit) {
        return fetchPublicOpportunities(client, { sort: "recent", limit });
      },

      async getRecentlyAdded(limit) {
        return fetchPublicOpportunities(client, {
          sort: "recent",
          activeOnly: true,
          limit,
        });
      },

      async getUpcomingDeadlines(limit) {
        return fetchPublicOpportunities(client, {
          sort: "deadline",
          requireDeadline: true,
          activeOnly: true,
          limit,
        });
      },

      async listAllSlugs() {
        const slugs: string[] = [];
        const pageSize = 500;
        for (let offset = 0; offset < 10000; offset += pageSize) {
          const { data, error } = await client
            .from("opportunities")
            .select("slug")
            .in("status", ["published", "closing_soon"])
            .order("id", { ascending: true })
            .range(offset, offset + pageSize - 1);
          if (error || !data || data.length === 0) break;
          slugs.push(...data.map((row) => row.slug as string));
          if (data.length < pageSize) break;
        }
        return slugs;
      },
    },

    companies: {
      async list(params) {
        let req = client
          .from("companies")
          .select(
            `id, slug, name, sector, industry, description,
             headquarters_city, headquarters_state, company_size_label,
             logo_url, careers_url, website_url, is_verified,
             company_locations ( locations ( id, slug, city, state, country, region, is_remote_proxy ) )`
          );

        const validSectors = new Set([
          "private",
          "public_sector",
          "government",
          "non_profit",
        ]);
        if (params?.sector && validSectors.has(params.sector)) {
          req = req.eq("sector", params.sector);
        } else if (params?.sector) {
          return [];
        }

        const nowIso = new Date().toISOString();
        const [{ data: compRows, error }, { data: oppCounts }, { data: evtCounts }] =
          await Promise.all([
            req,
            client
              .from("opportunities")
              .select("company_id")
              .in("status", ["published", "closing_soon"])
              .limit(10000),
            client
              .from("hiring_events")
              .select("company_id, starts_at, ends_at")
              .gte("starts_at", nowIso),
          ]);

        if (error || !compRows) {
          if (error) console.error("Supabase companies list error:", error.code);
          return [];
        }

        const oppCountMap = new Map<string, number>();
        for (const r of oppCounts ?? []) {
          const cid = r.company_id as string;
          oppCountMap.set(cid, (oppCountMap.get(cid) ?? 0) + 1);
        }

        const evtCountMap = new Map<string, number>();
        for (const r of evtCounts ?? []) {
          const cid = r.company_id as string;
          evtCountMap.set(cid, (evtCountMap.get(cid) ?? 0) + 1);
        }

        const needle = params?.q?.trim().toLowerCase() ?? "";

        const directory = (compRows as unknown as RawCompanyRow[])
          .map(mapCompany)
          .map(({ company, offices }): CompanyDirectoryItem => ({
            company,
            officeLocations: offices,
            activeOpportunityCount: oppCountMap.get(company.id) ?? 0,
            upcomingEventCount: evtCountMap.get(company.id) ?? 0,
            industries: [company.industry],
          }))
          .filter((item) => {
            if (!needle) return true;
            const offices = item.officeLocations
              .map((location) => `${location.city} ${location.state} ${location.region}`)
              .join(" ");
            return `${item.company.name} ${item.company.industry} ${item.company.headquartersCity} ${item.company.headquartersState} ${offices}`
              .toLowerCase()
              .includes(needle);
          });

        return directory.sort((a, b) => {
          if (params?.sort === "name") {
            return a.company.name.localeCompare(b.company.name);
          }
          return (
            b.activeOpportunityCount - a.activeOpportunityCount ||
            a.company.name.localeCompare(b.company.name)
          );
        });
      },

      async getBySlug(slug) {
        const { data, error } = await client
          .from("companies")
          .select(
            `id, slug, name, sector, industry, description,
             headquarters_city, headquarters_state, company_size_label,
             logo_url, careers_url, website_url, is_verified,
             company_locations ( locations ( id, slug, city, state, country, region, is_remote_proxy ) )`
          )
          .eq("slug", slug)
          .maybeSingle();

        if (error || !data) return null;

        const { company, offices } = mapCompany(data as unknown as RawCompanyRow);

        const [{ data: oppData }, { data: evtData }] = await Promise.all([
          client
            .from("opportunities")
            .select(OPPORTUNITY_SELECT)
            .eq("company_id", company.id)
            .in("status", PUBLIC_STATUSES)
            .order("last_verified_at", { ascending: false }),
          client
            .from("hiring_events")
            .select(
              `id, slug, title, company_id, opportunity_id, event_type, location_id,
               venue_details, starts_at, ends_at, registration_url, notes,
               companies ( id, slug, name, industry, sector ),
               locations ( id, slug, city, state, country, region, is_remote_proxy ),
               opportunities ( id, slug, title, employment_type, status )`
            )
            .eq("company_id", company.id)
            .order("starts_at", { ascending: true }),
        ]);

        const nowMs = Date.now();
        return {
          company,
          officeLocations: offices,
          opportunities: ((oppData ?? []) as unknown as RawOpportunityRow[])
            .map(mapOpportunityRow)
            .filter((item): item is OpportunityCardView => Boolean(item)),
          upcomingEvents: ((evtData ?? []) as unknown as RawEventRow[])
            .map(mapEventRow)
            .filter((e): e is HiringEventView => Boolean(e))
            .filter((e) => {
              const ms = new Date(e.event.endsAt ?? e.event.startsAt).getTime();
              return Number.isFinite(ms) && ms >= nowMs;
            }),
        };
      },

      async getFeatured(limit) {
        const all = await this.list();
        return all.filter((c) => c.activeOpportunityCount > 0).slice(0, limit);
      },

      async listAllSlugs() {
        const companyIdSet = new Set<string>();
        const pageSize = 1000;
        for (let offset = 0; offset < 10000; offset += pageSize) {
          const { data: activeOpps, error: oppErr } = await client
            .from("opportunities")
            .select("company_id")
            .in("status", ["published", "closing_soon"])
            .order("id", { ascending: true })
            .range(offset, offset + pageSize - 1);
          if (oppErr || !activeOpps || activeOpps.length === 0) break;
          for (const r of activeOpps) {
            if (r.company_id) companyIdSet.add(r.company_id as string);
          }
          if (activeOpps.length < pageSize) break;
        }
        const companyIds = Array.from(companyIdSet);
        if (companyIds.length === 0) return [];
        const slugs: string[] = [];
        for (let i = 0; i < companyIds.length; i += 100) {
          const { data, error } = await client
            .from("companies")
            .select("slug")
            .in("id", companyIds.slice(i, i + 100));
          if (error || !data) continue;
          slugs.push(...data.map((row) => row.slug as string));
        }
        return slugs;
      },
    },

    events: {
      async list(params) {
        let req = client
          .from("hiring_events")
          .select(
            `id, slug, title, company_id, opportunity_id, event_type, location_id,
             venue_details, starts_at, ends_at, registration_url, notes,
             companies ( id, slug, name, industry, sector ),
             locations ( id, slug, city, state, country, region, is_remote_proxy ),
             opportunities ( id, slug, title, employment_type, status )`
          )
          .order("starts_at", { ascending: true });

        if (params?.eventType) {
          req = req.eq("event_type", params.eventType);
        }

        const { data, error } = await req;
        if (error || !data) {
          if (error) console.error("Supabase events error:", error.code);
          return [];
        }

        const mapped = (data as unknown as RawEventRow[])
          .map(mapEventRow)
          .filter((e): e is HiringEventView => Boolean(e));

        if (params?.locationSlug) {
          return mapped.filter((e) => e.location?.slug === params.locationSlug);
        }

        return mapped;
      },

      async getUpcoming(limit) {
        const all = await this.list();
        const nowMs = Date.now();
        return all
          .filter((e) => {
            const endOrStart = e.event.endsAt ?? e.event.startsAt;
            const ms = new Date(endOrStart).getTime();
            return Number.isFinite(ms) && ms >= nowMs;
          })
          .slice(0, limit);
      },
    },

    reference: {
      async getLocations() {
        const { data } = await client
          .from("locations")
          .select("id, slug, city, state, country, region, is_remote_proxy")
          .order("city", { ascending: true });
        return ((data ?? []) as RawLocationRow[]).map(mapLocation);
      },

      async getCategories() {
        const { data } = await client
          .from("categories")
          .select("id, slug, name, description")
          .order("name", { ascending: true });
        return ((data ?? []) as RawCategoryRow[]).map(mapCategory);
      },

      async getSources() {
        const { data } = await client
          .from("job_sources")
          .select(
            "id, slug, name, access_method, website_url, attribution_label, terms_reference_url, is_active"
          )
          .eq("is_active", true)
          .order("name", { ascending: true });
        return ((data ?? []) as RawJobSourceRow[]).map(mapSource);
      },

      async getSkills() {
        const { data } = await client
          .from("skills")
          .select("id, slug, name, domain")
          .order("name", { ascending: true });
        return ((data ?? []) as RawSkillRow[]).map(mapSkill);
      },
    },
  };
}
