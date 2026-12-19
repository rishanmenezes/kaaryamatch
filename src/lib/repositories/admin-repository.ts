import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AdminDashboardStats,
  AdminOpportunityListItem,
  Category,
  Company,
  ConnectorProvider,
  DuplicateAuditEvent,
  DuplicateDecisionType,
  DuplicateMatchCandidate,
  EmploymentType,
  GeoEligibilityStatus,
  ImportBatchStatus,
  ImportRowDisposition,
  IntakeStatus,
  IntegrationAuthStatus,
  IntegrationHealthStatus,
  IntegrationMonitoringSummary,
  JobImportBatchSummary,
  JobImportRowRecord,
  JobIntakeRecord,
  JobSource,
  Location,
  OpportunityStatus,
  OpportunityStatusHistory,
  Skill,
  SourceAccessMethod,
  SourceCategory,
  SourceIntegrationConfig,
  SourcePermissionReview,
  SourceRedistributionStatus,
  SourceSyncRunRecord,
  SyncRunStatus,
  SyncRunTrigger,
  WorkMode,
} from "@/types/domain";
import type { DuplicateCandidateSourceRecord } from "@/lib/duplicate-detection";
import {
  classifyOpportunityVerification,
  getIstDayBounds,
} from "@/lib/intelligence/verification";

export interface AdminReferenceBundle {
  companies: Array<{ id: string; name: string; slug: string }>;
  categories: Category[];
  locations: Location[];
  skills: Skill[];
  sources: JobSource[];
}

export interface AdminOpportunityDetailRecord {
  id: string;
  slug: string;
  companyId: string;
  categoryId: string | null;
  title: string;
  summary: string;
  descriptionParagraphs: string[];
  responsibilities: string[];
  requiredSkillIds: string[];
  preferredSkillIds: string[];
  education: string[];
  acceptedBranches: string[];
  graduationBatches: number[];
  academicRequirements: string | null;
  backlogPolicy: string | null;
  eligibilityNotes: string[];
  experienceBand: string;
  minExperienceYears: number | null;
  maxExperienceYears: number | null;
  compensationKind: string;
  compensationMin: number | null;
  compensationMax: number | null;
  fixedPayInr: number | null;
  variablePayInr: number | null;
  compensationPeriod: string | null;
  compensationNotes: string | null;
  locationIds: string[];
  workMode: WorkMode;
  employmentType: EmploymentType;
  status: OpportunityStatus;
  applicationDeadline: string | null;
  originalPostedAt: string | null;
  applicationInstructions: string[];
  officialApplicationUrl: string | null;
  vacancyCount: number | null;
  firstDiscoveredAt: string;
  lastVerifiedAt: string;
  needsReverification: boolean;
  verificationIntervalDays: number;
  nextVerificationDueAt: string | null;
  sourceUpdatedAt: string | null;
  requiresCorrection: boolean;
  destinationInaccessible: boolean;
  destinationCheckedAt: string | null;
  verificationNotes: string | null;
  sourceReferences: Array<{
    id: string;
    sourceId: string;
    sourceName: string;
    sourceAccessMethod: SourceAccessMethod;
    externalJobId: string | null;
    sourceUrl: string;
    applicationUrl: string;
    isPrimary: boolean;
    sourcePostedAt: string | null;
    notes: string | null;
    discoveredAt: string;
    lastVerifiedAt: string;
  }>;
  statusHistory: OpportunityStatusHistory[];
}

export async function getAdminDashboardStats(
  supabase: SupabaseClient
): Promise<AdminDashboardStats> {
  const { startOfDayIso } = getIstDayBounds();

  const fetchAllOpportunitiesForStats = async () => {
    const pageSize = 1000;
    const all: Array<Record<string, unknown>> = [];
    for (let offset = 0; offset < 10000; offset += pageSize) {
      const { data, error } = await supabase
        .from("opportunities")
        .select(
          `id, status, needs_reverification, verification_interval_days,
           next_verification_due_at, application_deadline, requires_correction,
           destination_inaccessible, first_discovered_at, last_verified_at, updated_at`
        )
        .order("updated_at", { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (error || !data) break;
      all.push(...data);
      if (data.length < pageSize) break;
    }
    return { data: all };
  };

  const [
    allOppsRes,
    companyRes,
    sourcesRes,
    intakeRes,
    sourceRefsRes,
  ] = await Promise.all([
    fetchAllOpportunitiesForStats(),
    supabase.from("companies").select("id", { count: "exact", head: true }),
    supabase
      .from("job_sources")
      .select("id, name, source_category, redistribution_status, is_active"),
    supabase
      .from("job_intake_records")
      .select("id, intake_status, duplicate_matches"),
    supabase
      .from("source_references")
      .select("source_id, opportunity_id"),
  ]);

  const oppRows = (allOppsRes.data ?? []) as Array<{
    id: string;
    status: OpportunityStatus;
    needs_reverification: boolean;
    verification_interval_days: number | null;
    next_verification_due_at: string | null;
    application_deadline: string | null;
    requires_correction: boolean | null;
    destination_inaccessible: boolean | null;
    first_discovered_at: string;
    last_verified_at: string;
    updated_at: string;
  }>;

  let publishedCount = 0;
  let closingSoonCount = 0;
  let draftCount = 0;
  let needsVerificationCount = 0;
  let closedCount = 0;
  let addedTodayCount = 0;
  let verificationDueTodayCount = 0;
  let overdueVerificationCount = 0;
  let deadlinesApproachingCount = 0;
  let recentlyClosedCount = 0;
  let requiresCorrectionCount = 0;
  let destinationInaccessibleCount = 0;

  const startOfDayMs = new Date(startOfDayIso).getTime();

  for (const row of oppRows) {
    if (row.status === "published" || row.status === "closing_soon") {
      publishedCount += 1;
    }
    if (row.status === "closing_soon") closingSoonCount += 1;
    if (row.status === "draft") draftCount += 1;
    if (row.needs_reverification) needsVerificationCount += 1;
    if (
      row.status === "closed" ||
      row.status === "expired" ||
      row.status === "archived"
    ) {
      closedCount += 1;
    }
    if (new Date(row.first_discovered_at).getTime() >= startOfDayMs) {
      addedTodayCount += 1;
    }

    const v = classifyOpportunityVerification({
      status: row.status,
      lastVerifiedAt: row.last_verified_at,
      nextVerificationDueAt: row.next_verification_due_at,
      verificationIntervalDays: row.verification_interval_days ?? 7,
      applicationDeadline: row.application_deadline,
      needsReverification: Boolean(row.needs_reverification),
      requiresCorrection: Boolean(row.requires_correction),
      destinationInaccessible: Boolean(row.destination_inaccessible),
      updatedAt: row.updated_at,
    });

    if (v.isDueToday) verificationDueTodayCount += 1;
    if (v.isOverdue) overdueVerificationCount += 1;
    if (v.isDeadlineApproaching) deadlinesApproachingCount += 1;
    if (v.isRecentlyClosed) recentlyClosedCount += 1;
    if (v.requiresCorrection) requiresCorrectionCount += 1;
    if (v.destinationInaccessible) destinationInaccessibleCount += 1;
  }

  const intakeRows = (intakeRes.data ?? []) as Array<{
    id: string;
    intake_status: IntakeStatus;
    duplicate_matches: unknown[];
  }>;

  let pendingIntakeCount = 0;
  let awaitingReviewCount = 0;
  let duplicateFlaggedCount = 0;
  for (const row of intakeRows) {
    if (
      row.intake_status === "draft_intake" ||
      row.intake_status === "extracted" ||
      row.intake_status === "awaiting_review" ||
      row.intake_status === "duplicate_flagged"
    ) {
      pendingIntakeCount += 1;
    }
    if (
      row.intake_status === "extracted" ||
      row.intake_status === "awaiting_review"
    ) {
      awaitingReviewCount += 1;
    }
    if (
      row.intake_status === "duplicate_flagged" ||
      (Array.isArray(row.duplicate_matches) &&
        row.duplicate_matches.length > 0 &&
        row.intake_status !== "attached_source" &&
        row.intake_status !== "unrelated_confirmed" &&
        row.intake_status !== "converted" &&
        row.intake_status !== "archived")
    ) {
      duplicateFlaggedCount += 1;
    }
  }

  const sources = (sourcesRes.data ?? []) as Array<{
    id: string;
    name: string;
    source_category: SourceCategory;
    redistribution_status: SourceRedistributionStatus;
    is_active: boolean;
  }>;

  // Distinct opportunity count discovered per source (never conflated with platform totals)
  const sourceOppSets = new Map<string, Set<string>>();
  for (const ref of (sourceRefsRes.data ?? []) as Array<{
    source_id: string;
    opportunity_id: string;
  }>) {
    if (!sourceOppSets.has(ref.source_id)) {
      sourceOppSets.set(ref.source_id, new Set());
    }
    sourceOppSets.get(ref.source_id)!.add(ref.opportunity_id);
  }

  const bySource = sources
    .map((s) => ({
      sourceId: s.id,
      sourceName: s.name,
      sourceCategory: s.source_category ?? "other_permitted",
      redistributionStatus: s.redistribution_status ?? "permission_required",
      discoveredCount: sourceOppSets.get(s.id)?.size ?? 0,
    }))
    .sort((a, b) => b.discoveredCount - a.discoveredCount || a.sourceName.localeCompare(b.sourceName));

  return {
    publishedCount,
    closingSoonCount,
    draftCount,
    needsVerificationCount,
    closedCount,
    companyCount: companyRes.count ?? 0,
    activeSourceCount: sources.filter((s) => s.is_active).length,
    addedTodayCount,
    pendingIntakeCount,
    awaitingReviewCount,
    duplicateFlaggedCount,
    verificationDueTodayCount,
    overdueVerificationCount,
    deadlinesApproachingCount,
    recentlyClosedCount,
    requiresCorrectionCount,
    destinationInaccessibleCount,
    bySource,
  };
}

export async function listAdminOpportunities(
  supabase: SupabaseClient,
  filters?: {
    q?: string;
    status?: string;
    needsVerificationOnly?: boolean;
    limit?: number;
  }
): Promise<AdminOpportunityListItem[]> {
  let req = supabase
    .from("opportunities")
    .select(
      `id, slug, title, company_id, employment_type, work_mode, status,
       needs_reverification, verification_interval_days, next_verification_due_at,
       source_updated_at, requires_correction, destination_inaccessible,
       destination_checked_at, verification_notes,
       application_deadline, original_posted_at,
       first_discovered_at, last_verified_at, updated_at,
       companies ( name ),
       opportunity_locations ( locations ( city ) ),
       source_references ( id )`
    )
    .order("updated_at", { ascending: false })
    .limit(filters?.limit ?? 150);

  if (filters?.status && filters.status !== "all") {
    req = req.eq("status", filters.status);
  }

  if (filters?.needsVerificationOnly) {
    req = req.eq("needs_reverification", true);
  }

  const { data, error } = await req;
  if (error || !data) {
    if (error) console.error("Admin list opportunities error:", error.code);
    return [];
  }

  const needle = filters?.q?.trim().toLowerCase() ?? "";

  return (
    data as unknown as Array<{
      id: string;
      slug: string;
      title: string;
      company_id: string;
      employment_type: EmploymentType;
      work_mode: WorkMode;
      status: OpportunityStatus;
      needs_reverification: boolean;
      verification_interval_days: number | null;
      next_verification_due_at: string | null;
      source_updated_at: string | null;
      requires_correction: boolean | null;
      destination_inaccessible: boolean | null;
      destination_checked_at: string | null;
      verification_notes: string | null;
      application_deadline: string | null;
      original_posted_at: string | null;
      first_discovered_at: string;
      last_verified_at: string;
      updated_at: string;
      companies: { name: string } | null;
      opportunity_locations: Array<{ locations: { city: string } | null }>;
      source_references: Array<{ id: string }>;
    }>
  )
    .map((row): AdminOpportunityListItem => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      companyId: row.company_id,
      companyName: row.companies?.name ?? "Unknown company",
      employmentType: row.employment_type,
      workMode: row.work_mode,
      status: row.status,
      needsReverification: Boolean(row.needs_reverification),
      verificationIntervalDays: row.verification_interval_days ?? 7,
      nextVerificationDueAt: row.next_verification_due_at,
      sourceUpdatedAt: row.source_updated_at,
      requiresCorrection: Boolean(row.requires_correction),
      destinationInaccessible: Boolean(row.destination_inaccessible),
      destinationCheckedAt: row.destination_checked_at,
      verificationNotes: row.verification_notes,
      locationNames: (row.opportunity_locations ?? [])
        .map((j) => j.locations?.city)
        .filter((c): c is string => Boolean(c)),
      sourceCount: row.source_references?.length ?? 0,
      applicationDeadline: row.application_deadline,
      originalPostedAt: row.original_posted_at,
      firstDiscoveredAt: row.first_discovered_at,
      lastVerifiedAt: row.last_verified_at,
      updatedAt: row.updated_at,
    }))
    .filter((item) => {
      if (!needle) return true;
      return `${item.title} ${item.companyName} ${item.locationNames.join(" ")}`
        .toLowerCase()
        .includes(needle);
    });
}

export async function getAdminOpportunityById(
  supabase: SupabaseClient,
  id: string
): Promise<AdminOpportunityDetailRecord | null> {
  const [{ data, error }, { data: historyRows }] = await Promise.all([
    supabase
      .from("opportunities")
      .select(
        `id, slug, company_id, category_id, title, summary,
         description_paragraphs, responsibilities, education, accepted_branches,
         graduation_batches, academic_requirements, backlog_policy, eligibility_notes,
         experience_band, min_experience_years, max_experience_years,
         compensation_kind, compensation_min, compensation_max,
         fixed_pay_inr, variable_pay_inr, compensation_period, compensation_notes,
         work_mode, employment_type, status, application_deadline, original_posted_at,
         application_instructions, official_application_url, vacancy_count,
         first_discovered_at, last_verified_at, needs_reverification,
         verification_interval_days, next_verification_due_at, source_updated_at,
         requires_correction, destination_inaccessible, destination_checked_at,
         verification_notes,
         opportunity_locations ( location_id ),
         opportunity_skills ( skill_id, requirement_level ),
         source_references (
           id, source_id, external_job_id, source_url, application_url,
           is_primary, source_posted_at, notes, discovered_at, last_verified_at,
           job_sources ( name, access_method )
         )`
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("opportunity_status_history")
      .select("id, opportunity_id, from_status, to_status, reason, changed_by_admin_id, changed_at")
      .eq("opportunity_id", id)
      .order("changed_at", { ascending: false }),
  ]);

  if (error || !data) return null;

  const row = data as unknown as {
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
    experience_band: string;
    min_experience_years: number | null;
    max_experience_years: number | null;
    compensation_kind: string;
    compensation_min: number | null;
    compensation_max: number | null;
    fixed_pay_inr: number | null;
    variable_pay_inr: number | null;
    compensation_period: string | null;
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
    needs_reverification: boolean;
    verification_interval_days: number | null;
    next_verification_due_at: string | null;
    source_updated_at: string | null;
    requires_correction: boolean | null;
    destination_inaccessible: boolean | null;
    destination_checked_at: string | null;
    verification_notes: string | null;
    opportunity_locations: Array<{ location_id: string }>;
    opportunity_skills: Array<{
      skill_id: string;
      requirement_level: "required" | "preferred";
    }>;
    source_references: Array<{
      id: string;
      source_id: string;
      external_job_id: string | null;
      source_url: string;
      application_url: string;
      is_primary: boolean;
      source_posted_at: string | null;
      notes: string | null;
      discovered_at: string;
      last_verified_at: string;
      job_sources: { name: string; access_method: SourceAccessMethod } | null;
    }>;
  };

  return {
    id: row.id,
    slug: row.slug,
    companyId: row.company_id,
    categoryId: row.category_id,
    title: row.title,
    summary: row.summary,
    descriptionParagraphs: row.description_paragraphs ?? [],
    responsibilities: row.responsibilities ?? [],
    requiredSkillIds: (row.opportunity_skills ?? [])
      .filter((s) => s.requirement_level === "required")
      .map((s) => s.skill_id),
    preferredSkillIds: (row.opportunity_skills ?? [])
      .filter((s) => s.requirement_level === "preferred")
      .map((s) => s.skill_id),
    education: row.education ?? [],
    acceptedBranches: row.accepted_branches ?? [],
    graduationBatches: row.graduation_batches ?? [],
    academicRequirements: row.academic_requirements,
    backlogPolicy: row.backlog_policy,
    eligibilityNotes: row.eligibility_notes ?? [],
    experienceBand: row.experience_band,
    minExperienceYears: row.min_experience_years,
    maxExperienceYears: row.max_experience_years,
    compensationKind: row.compensation_kind,
    compensationMin: row.compensation_min,
    compensationMax: row.compensation_max,
    fixedPayInr: row.fixed_pay_inr,
    variablePayInr: row.variable_pay_inr,
    compensationPeriod: row.compensation_period,
    compensationNotes: row.compensation_notes,
    locationIds: (row.opportunity_locations ?? []).map((l) => l.location_id),
    workMode: row.work_mode,
    employmentType: row.employment_type,
    status: row.status,
    applicationDeadline: row.application_deadline,
    originalPostedAt: row.original_posted_at,
    applicationInstructions: row.application_instructions ?? [],
    officialApplicationUrl: row.official_application_url,
    vacancyCount: row.vacancy_count,
    firstDiscoveredAt: row.first_discovered_at,
    lastVerifiedAt: row.last_verified_at,
    needsReverification: Boolean(row.needs_reverification),
    verificationIntervalDays: row.verification_interval_days ?? 7,
    nextVerificationDueAt: row.next_verification_due_at,
    sourceUpdatedAt: row.source_updated_at,
    requiresCorrection: Boolean(row.requires_correction),
    destinationInaccessible: Boolean(row.destination_inaccessible),
    destinationCheckedAt: row.destination_checked_at,
    verificationNotes: row.verification_notes,
    sourceReferences: (row.source_references ?? [])
      .map((ref) => ({
        id: ref.id,
        sourceId: ref.source_id,
        sourceName: ref.job_sources?.name ?? "Unknown source",
        sourceAccessMethod: ref.job_sources?.access_method ?? "manual_curation",
        externalJobId: ref.external_job_id,
        sourceUrl: ref.source_url,
        applicationUrl: ref.application_url,
        isPrimary: ref.is_primary,
        sourcePostedAt: ref.source_posted_at,
        notes: ref.notes,
        discoveredAt: ref.discovered_at,
        lastVerifiedAt: ref.last_verified_at,
      }))
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)),
    statusHistory: ((historyRows ?? []) as Array<{
      id: string;
      opportunity_id: string;
      from_status: OpportunityStatus | null;
      to_status: OpportunityStatus;
      reason: string | null;
      changed_by_admin_id: string | null;
      changed_at: string;
    }>).map((h) => ({
      id: h.id,
      opportunityId: h.opportunity_id,
      fromStatus: h.from_status,
      toStatus: h.to_status,
      reason: h.reason,
      changedByAdminId: h.changed_by_admin_id,
      changedAt: h.changed_at,
    })),
  };
}

export async function getAdminReferenceBundle(
  supabase: SupabaseClient
): Promise<AdminReferenceBundle> {
  const [companiesRes, categoriesRes, locationsRes, skillsRes, sourcesRes] =
    await Promise.all([
      supabase.from("companies").select("id, name, slug").order("name"),
      supabase.from("categories").select("id, slug, name, description").order("name"),
      supabase
        .from("locations")
        .select("id, slug, city, state, country, region, is_remote_proxy")
        .order("city"),
      supabase.from("skills").select("id, slug, name, domain").order("name"),
      supabase
        .from("job_sources")
        .select(
          `id, slug, name, access_method, source_category, redistribution_status,
           last_permissions_review_at, website_url, attribution_label,
           terms_reference_url, is_active`
        )
        .order("name"),
    ]);

  return {
    companies: (companiesRes.data ?? []) as Array<{
      id: string;
      name: string;
      slug: string;
    }>,
    categories: (categoriesRes.data ?? []) as Category[],
    locations: ((locationsRes.data ?? []) as Array<{
      id: string;
      slug: string;
      city: string;
      state: string;
      country: string;
      region: string;
      is_remote_proxy: boolean;
    }>).map((l) => ({
      id: l.id,
      slug: l.slug,
      city: l.city,
      state: l.state,
      country: "IN",
      region: l.region as Location["region"],
      isRemoteProxy: l.is_remote_proxy,
    })),
    skills: (skillsRes.data ?? []) as Skill[],
    sources: ((sourcesRes.data ?? []) as Array<{
      id: string;
      slug: string;
      name: string;
      access_method: SourceAccessMethod;
      source_category: SourceCategory | null;
      redistribution_status: SourceRedistributionStatus | null;
      last_permissions_review_at: string | null;
      website_url: string;
      attribution_label: string;
      terms_reference_url: string | null;
      is_active: boolean;
    }>).map((s) => ({
      id: s.id,
      slug: s.slug,
      name: s.name,
      accessMethod: s.access_method,
      sourceCategory: s.source_category ?? "other_permitted",
      redistributionStatus: s.redistribution_status ?? "permission_required",
      lastPermissionsReviewAt: s.last_permissions_review_at,
      websiteUrl: s.website_url,
      attributionLabel: s.attribution_label,
      termsReferenceUrl: s.terms_reference_url,
      isActive: s.is_active,
    })),
  };
}

export async function listAdminCompanies(
  supabase: SupabaseClient,
  q?: string
): Promise<Array<Company & { locationIds: string[]; opportunityCount: number }>> {
  const [{ data, error }, { data: oppRows }] = await Promise.all([
    supabase
      .from("companies")
      .select(
        `id, slug, name, sector, industry, description,
         headquarters_city, headquarters_state, company_size_label,
         logo_url, careers_url, website_url, is_verified,
         company_locations ( location_id )`
      )
      .order("name"),
    supabase.from("opportunities").select("company_id"),
  ]);

  if (error || !data) return [];

  const counts = new Map<string, number>();
  for (const row of oppRows ?? []) {
    const cid = row.company_id as string;
    counts.set(cid, (counts.get(cid) ?? 0) + 1);
  }

  const needle = q?.trim().toLowerCase() ?? "";

  return (data as unknown as Array<{
    id: string;
    slug: string;
    name: string;
    sector: Company["sector"];
    industry: string;
    description: string;
    headquarters_city: string;
    headquarters_state: string;
    company_size_label: string | null;
    logo_url: string | null;
    careers_url: string | null;
    website_url: string | null;
    is_verified: boolean;
    company_locations: Array<{ location_id: string }>;
  }>)
    .map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      sector: c.sector,
      industry: c.industry,
      description: c.description,
      headquartersCity: c.headquarters_city,
      headquartersState: c.headquarters_state,
      officeLocationSlugs: [],
      locationIds: (c.company_locations ?? []).map((l) => l.location_id),
      companySizeLabel: c.company_size_label,
      logoUrl: c.logo_url,
      careersUrl: c.careers_url,
      websiteUrl: c.website_url,
      isVerified: c.is_verified,
      opportunityCount: counts.get(c.id) ?? 0,
    }))
    .filter((c) => {
      if (!needle) return true;
      return `${c.name} ${c.industry} ${c.headquartersCity}`
        .toLowerCase()
        .includes(needle);
    });
}

export async function getAdminCompanyById(
  supabase: SupabaseClient,
  id: string
): Promise<(Company & { locationIds: string[] }) | null> {
  const { data, error } = await supabase
    .from("companies")
    .select(
      `id, slug, name, sector, industry, description,
       headquarters_city, headquarters_state, company_size_label,
       logo_url, careers_url, website_url, is_verified,
       company_locations ( location_id )`
    )
    .eq("id", id)
    .maybeSingle();

  if (error || !data) return null;
  const c = data as unknown as {
    id: string;
    slug: string;
    name: string;
    sector: Company["sector"];
    industry: string;
    description: string;
    headquarters_city: string;
    headquarters_state: string;
    company_size_label: string | null;
    logo_url: string | null;
    careers_url: string | null;
    website_url: string | null;
    is_verified: boolean;
    company_locations: Array<{ location_id: string }>;
  };

  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    sector: c.sector,
    industry: c.industry,
    description: c.description,
    headquartersCity: c.headquarters_city,
    headquartersState: c.headquarters_state,
    officeLocationSlugs: [],
    locationIds: (c.company_locations ?? []).map((l) => l.location_id),
    companySizeLabel: c.company_size_label,
    logoUrl: c.logo_url,
    careersUrl: c.careers_url,
    websiteUrl: c.website_url,
    isVerified: c.is_verified,
  };
}

export async function listDuplicateProbeRecords(
  supabase: SupabaseClient
): Promise<DuplicateCandidateSourceRecord[]> {
  const { data, error } = await supabase
    .from("opportunities")
    .select(
      `id, company_id, title, summary, description_paragraphs, employment_type,
       status, official_application_url,
       companies ( name ),
       opportunity_locations ( location_id ),
       source_references ( external_job_id, source_url, application_url )`
    )
    .limit(500);

  if (error || !data) return [];

  return (data as unknown as Array<{
    id: string;
    company_id: string;
    title: string;
    summary: string | null;
    description_paragraphs: string[] | null;
    employment_type: EmploymentType;
    status: OpportunityStatus;
    official_application_url: string | null;
    companies: { name: string } | null;
    opportunity_locations: Array<{ location_id: string }>;
    source_references: Array<{
      external_job_id: string | null;
      source_url: string;
      application_url: string;
    }>;
  }>).map((row) => ({
    id: row.id,
    companyId: row.company_id,
    companyName: row.companies?.name ?? "Unknown",
    title: row.title,
    status: row.status,
    employmentType: row.employment_type,
    descriptionText: [row.summary ?? "", ...(row.description_paragraphs ?? [])]
      .join(" ")
      .trim(),
    locationIds: (row.opportunity_locations ?? []).map((l) => l.location_id),
    externalJobIds: (row.source_references ?? [])
      .map((r) => r.external_job_id)
      .filter((v): v is string => Boolean(v)),
    urls: [
      ...(row.official_application_url ? [row.official_application_url] : []),
      ...(row.source_references ?? []).flatMap((r) => [
        r.source_url,
        r.application_url,
      ]),
    ],
  }));
}

/* -------------------------------------------------------------------------- */
/* Milestone 4: Private Job Intelligence, Intake, Imports & Governance        */
/* -------------------------------------------------------------------------- */

export async function listSourcePermissionReviews(
  supabase: SupabaseClient,
  limit = 100
): Promise<SourcePermissionReview[]> {
  const { data, error } = await supabase
    .from("source_permission_reviews")
    .select(
      "id, source_id, source_category, redistribution_status, terms_url_checked, admin_notes, reviewed_by_admin_id, reviewed_at"
    )
    .order("reviewed_at", { ascending: false })
    .limit(limit);

  if (error || !data) return [];

  return (data as Array<{
    id: string;
    source_id: string;
    source_category: SourceCategory;
    redistribution_status: SourceRedistributionStatus;
    terms_url_checked: string | null;
    admin_notes: string | null;
    reviewed_by_admin_id: string | null;
    reviewed_at: string;
  }>).map((r) => ({
    id: r.id,
    sourceId: r.source_id,
    sourceCategory: r.source_category,
    redistributionStatus: r.redistribution_status,
    termsUrlChecked: r.terms_url_checked,
    adminNotes: r.admin_notes,
    reviewedByAdminId: r.reviewed_by_admin_id,
    reviewedAt: r.reviewed_at,
  }));
}

function mapIntakeRow(row: {
  id: string;
  title: string | null;
  company_id: string | null;
  proposed_company_name: string | null;
  source_id: string | null;
  source_url: string | null;
  official_application_url: string | null;
  external_job_id: string | null;
  employment_type: EmploymentType | null;
  work_mode: WorkMode | null;
  location_text: string | null;
  location_ids: string[] | null;
  raw_description: string;
  admin_notes: string | null;
  intake_status: IntakeStatus;
  extracted_payload: Record<string, unknown> | null;
  evidence_map: Record<string, { value: string; excerpt: string; origin: "explicit" | "inferred" }> | null;
  confirmation_fields: string[] | null;
  duplicate_matches: DuplicateMatchCandidate[] | null;
  linked_opportunity_id: string | null;
  import_batch_id: string | null;
  integration_config_id: string | null;
  sync_run_id: string | null;
  geo_eligibility: GeoEligibilityStatus | null;
  geo_reason: string | null;
  created_at: string;
  updated_at: string;
  companies: { name: string } | null;
  job_sources: {
    name: string;
    source_category: SourceCategory | null;
    redistribution_status: SourceRedistributionStatus | null;
  } | null;
}): JobIntakeRecord {
  return {
    id: row.id,
    title: row.title,
    companyId: row.company_id,
    companyName: row.companies?.name ?? null,
    proposedCompanyName: row.proposed_company_name,
    sourceId: row.source_id,
    sourceName: row.job_sources?.name ?? null,
    sourceCategory: row.job_sources?.source_category ?? null,
    redistributionStatus: row.job_sources?.redistribution_status ?? null,
    sourceUrl: row.source_url,
    officialApplicationUrl: row.official_application_url,
    externalJobId: row.external_job_id,
    employmentType: row.employment_type,
    workMode: row.work_mode,
    locationText: row.location_text,
    locationIds: row.location_ids ?? [],
    rawDescription: row.raw_description ?? "",
    adminNotes: row.admin_notes,
    intakeStatus: row.intake_status,
    extractedPayload: row.extracted_payload,
    evidenceMap: row.evidence_map,
    confirmationFields: row.confirmation_fields ?? [],
    duplicateMatches: row.duplicate_matches ?? [],
    linkedOpportunityId: row.linked_opportunity_id,
    importBatchId: row.import_batch_id,
    integrationConfigId: row.integration_config_id,
    syncRunId: row.sync_run_id,
    geoEligibility: row.geo_eligibility,
    geoReason: row.geo_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listJobIntakeRecords(
  supabase: SupabaseClient,
  filters?: { status?: string; limit?: number }
): Promise<JobIntakeRecord[]> {
  let req = supabase
    .from("job_intake_records")
    .select(
      `id, title, company_id, proposed_company_name, source_id, source_url,
       official_application_url, external_job_id, employment_type, work_mode,
       location_text, location_ids, raw_description, admin_notes, intake_status,
       extracted_payload, evidence_map, confirmation_fields, duplicate_matches,
       linked_opportunity_id, import_batch_id, integration_config_id, sync_run_id,
       geo_eligibility, geo_reason, created_at, updated_at,
       companies ( name ),
       job_sources ( name, source_category, redistribution_status )`
    )
    .order("updated_at", { ascending: false })
    .limit(filters?.limit ?? 100);

  if (filters?.status && filters.status !== "all") {
    req = req.eq("intake_status", filters.status);
  }

  const { data, error } = await req;
  if (error || !data) return [];

  return (data as unknown as Parameters<typeof mapIntakeRow>[0][]).map(mapIntakeRow);
}

export async function listDuplicateAuditEvents(
  supabase: SupabaseClient,
  limit = 50
): Promise<DuplicateAuditEvent[]> {
  const { data, error } = await supabase
    .from("duplicate_audit_events")
    .select(
      "id, intake_record_id, import_row_id, target_opportunity_id, source_reference_id, decision, reason, decided_by_admin_id, decided_at"
    )
    .order("decided_at", { ascending: false })
    .limit(limit);

  if (error || !data) return [];

  return (data as Array<{
    id: string;
    intake_record_id: string | null;
    import_row_id: string | null;
    target_opportunity_id: string | null;
    source_reference_id: string | null;
    decision: DuplicateDecisionType;
    reason: string | null;
    decided_by_admin_id: string | null;
    decided_at: string;
  }>).map((r) => ({
    id: r.id,
    intakeRecordId: r.intake_record_id,
    importRowId: r.import_row_id,
    targetOpportunityId: r.target_opportunity_id,
    sourceReferenceId: r.source_reference_id,
    decision: r.decision,
    reason: r.reason,
    decidedByAdminId: r.decided_by_admin_id,
    decidedAt: r.decided_at,
  }));
}

export async function listJobImportBatches(
  supabase: SupabaseClient,
  limit = 30
): Promise<JobImportBatchSummary[]> {
  const { data, error } = await supabase
    .from("job_import_batches")
    .select(
      `id, file_name, file_size_bytes, source_id, column_mapping,
       total_rows, valid_rows, invalid_rows, duplicate_rows,
       unknown_company_rows, imported_rows, status, error_summary,
       created_at, completed_at,
       job_sources ( name )`
    )
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !data) return [];

  return (data as unknown as Array<{
    id: string;
    file_name: string;
    file_size_bytes: number;
    source_id: string | null;
    column_mapping: Record<string, string>;
    total_rows: number;
    valid_rows: number;
    invalid_rows: number;
    duplicate_rows: number;
    unknown_company_rows: number;
    imported_rows: number;
    status: ImportBatchStatus;
    error_summary: Array<{ rowNumber: number; message: string }>;
    created_at: string;
    completed_at: string | null;
    job_sources: { name: string } | null;
  }>).map((b) => ({
    id: b.id,
    fileName: b.file_name,
    fileSizeBytes: b.file_size_bytes,
    sourceId: b.source_id,
    sourceName: b.job_sources?.name ?? null,
    columnMapping: b.column_mapping ?? {},
    totalRows: b.total_rows,
    validRows: b.valid_rows,
    invalidRows: b.invalid_rows,
    duplicateRows: b.duplicate_rows,
    unknownCompanyRows: b.unknown_company_rows,
    importedRows: b.imported_rows,
    status: b.status,
    errorSummary: b.error_summary ?? [],
    createdAt: b.created_at,
    completedAt: b.completed_at,
  }));
}

export async function listJobImportRows(
  supabase: SupabaseClient,
  batchId: string,
  limit = 200
): Promise<JobImportRowRecord[]> {
  const { data, error } = await supabase
    .from("job_import_rows")
    .select(
      `id, batch_id, row_number, raw_data, mapped_data, validation_errors,
       duplicate_matches, unknown_company, disposition, intake_record_id,
       opportunity_id, created_at`
    )
    .eq("batch_id", batchId)
    .order("row_number", { ascending: true })
    .limit(limit);

  if (error || !data) return [];

  return (data as Array<{
    id: string;
    batch_id: string;
    row_number: number;
    raw_data: Record<string, string>;
    mapped_data: Record<string, unknown>;
    validation_errors: string[];
    duplicate_matches: DuplicateMatchCandidate[];
    unknown_company: boolean;
    disposition: ImportRowDisposition;
    intake_record_id: string | null;
    opportunity_id: string | null;
    created_at: string;
  }>).map((r) => ({
    id: r.id,
    batchId: r.batch_id,
    rowNumber: r.row_number,
    rawData: r.raw_data ?? {},
    mappedData: r.mapped_data ?? {},
    validationErrors: r.validation_errors ?? [],
    duplicateMatches: r.duplicate_matches ?? [],
    unknownCompany: Boolean(r.unknown_company),
    disposition: r.disposition,
    intakeRecordId: r.intake_record_id,
    opportunityId: r.opportunity_id,
    createdAt: r.created_at,
  }));
}

/* -------------------------------------------------------------------------- */
/* Milestone 5: Authorized Source Integration Configs & Sync Monitoring       */
/* -------------------------------------------------------------------------- */

interface RawIntegrationConfigRow {
  id: string;
  source_id: string;
  company_id: string | null;
  provider: ConnectorProvider;
  display_label: string;
  board_identifier: string | null;
  region_variant: "global" | "eu" | "in";
  public_board_url: string | null;
  authorization_method: string | null;
  authorization_status: IntegrationAuthStatus;
  authorization_confirmed_at: string | null;
  terms_url: string | null;
  retain_raw_payload: boolean;
  allow_full_description: boolean;
  sync_interval_minutes: number;
  max_pages_per_run: number;
  is_active: boolean;
  next_scheduled_sync_at: string | null;
  last_sync_at: string | null;
  last_success_at: string | null;
  last_failure_at: string | null;
  last_error_message: string | null;
  last_health_status: IntegrationHealthStatus;
  last_health_checked_at: string | null;
  created_at: string;
  updated_at: string;
  job_sources: {
    name: string;
    source_category: SourceCategory | null;
    redistribution_status: SourceRedistributionStatus | null;
    is_active: boolean;
  } | null;
  companies: { name: string } | null;
}

function mapIntegrationConfigRow(row: RawIntegrationConfigRow): SourceIntegrationConfig {
  return {
    id: row.id,
    sourceId: row.source_id,
    sourceName: row.job_sources?.name ?? null,
    sourceCategory: row.job_sources?.source_category ?? null,
    redistributionStatus: row.job_sources?.redistribution_status ?? null,
    companyId: row.company_id,
    companyName: row.companies?.name ?? null,
    provider: row.provider,
    displayLabel: row.display_label,
    boardIdentifier: row.board_identifier,
    regionVariant: row.region_variant,
    publicBoardUrl: row.public_board_url,
    authorizationMethod: row.authorization_method,
    authorizationStatus: row.authorization_status,
    authorizationConfirmedAt: row.authorization_confirmed_at,
    termsUrl: row.terms_url,
    retainRawPayload: Boolean(row.retain_raw_payload),
    allowFullDescription: Boolean(row.allow_full_description),
    syncIntervalMinutes: row.sync_interval_minutes,
    maxPagesPerRun: row.max_pages_per_run,
    isActive: Boolean(row.is_active),
    nextScheduledSyncAt: row.next_scheduled_sync_at,
    lastSyncAt: row.last_sync_at,
    lastSuccessAt: row.last_success_at,
    lastFailureAt: row.last_failure_at,
    lastErrorMessage: row.last_error_message,
    lastHealthStatus: row.last_health_status,
    lastHealthCheckedAt: row.last_health_checked_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const INTEGRATION_CONFIG_SELECT = `
  id, source_id, company_id, provider, display_label, board_identifier,
  region_variant, public_board_url, authorization_method, authorization_status,
  authorization_confirmed_at, terms_url, retain_raw_payload, allow_full_description,
  sync_interval_minutes, max_pages_per_run, is_active, next_scheduled_sync_at,
  last_sync_at, last_success_at, last_failure_at, last_error_message,
  last_health_status, last_health_checked_at, created_at, updated_at,
  job_sources ( name, source_category, redistribution_status, is_active ),
  companies ( name )
`;

export async function listSourceIntegrationConfigs(
  supabase: SupabaseClient
): Promise<SourceIntegrationConfig[]> {
  const { data, error } = await supabase
    .from("source_integration_configs")
    .select(INTEGRATION_CONFIG_SELECT)
    .order("updated_at", { ascending: false });

  if (error || !data) return [];
  return (data as unknown as RawIntegrationConfigRow[]).map(mapIntegrationConfigRow);
}

export async function getSourceIntegrationConfigWithRuntime(
  supabase: SupabaseClient,
  configId: string
): Promise<{
  config: SourceIntegrationConfig;
  sourceIsActive: boolean;
} | null> {
  const { data, error } = await supabase
    .from("source_integration_configs")
    .select(INTEGRATION_CONFIG_SELECT)
    .eq("id", configId)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as unknown as RawIntegrationConfigRow;
  return {
    config: mapIntegrationConfigRow(row),
    sourceIsActive: Boolean(row.job_sources?.is_active ?? false),
  };
}

export async function listSourceSyncRuns(
  supabase: SupabaseClient,
  limit = 40
): Promise<SourceSyncRunRecord[]> {
  const { data, error } = await supabase
    .from("source_sync_runs")
    .select(
      `id, integration_config_id, source_id, provider, trigger_type, status,
       requests_made, rate_limit_events, pages_fetched, jobs_fetched,
       jobs_eligible_india, jobs_quarantined_ambiguous, jobs_rejected_non_india,
       jobs_excluded_unpublished, duplicates_detected, intake_records_created,
       intake_records_updated, closed_detected_count, error_summary, error_details,
       duration_ms, started_at, finished_at,
       source_integration_configs ( display_label )`
    )
    .order("started_at", { ascending: false })
    .limit(limit);

  if (error || !data) return [];

  return (data as unknown as Array<{
    id: string;
    integration_config_id: string;
    source_id: string | null;
    provider: ConnectorProvider;
    trigger_type: SyncRunTrigger;
    status: SyncRunStatus;
    requests_made: number;
    rate_limit_events: number;
    pages_fetched: number;
    jobs_fetched: number;
    jobs_eligible_india: number;
    jobs_quarantined_ambiguous: number;
    jobs_rejected_non_india: number;
    jobs_excluded_unpublished: number;
    duplicates_detected: number;
    intake_records_created: number;
    intake_records_updated: number;
    closed_detected_count: number;
    error_summary: string | null;
    error_details: Array<{ stage: string; message: string; externalJobId?: string }>;
    duration_ms: number | null;
    started_at: string;
    finished_at: string | null;
    source_integration_configs: { display_label: string } | null;
  }>).map((r) => ({
    id: r.id,
    integrationConfigId: r.integration_config_id,
    integrationLabel: r.source_integration_configs?.display_label ?? null,
    sourceId: r.source_id,
    provider: r.provider,
    triggerType: r.trigger_type,
    status: r.status,
    requestsMade: r.requests_made,
    rateLimitEvents: r.rate_limit_events,
    pagesFetched: r.pages_fetched,
    jobsFetched: r.jobs_fetched,
    jobsEligibleIndia: r.jobs_eligible_india,
    jobsQuarantinedAmbiguous: r.jobs_quarantined_ambiguous,
    jobsRejectedNonIndia: r.jobs_rejected_non_india,
    jobsExcludedUnpublished: r.jobs_excluded_unpublished,
    duplicatesDetected: r.duplicates_detected,
    intakeRecordsCreated: r.intake_records_created,
    intakeRecordsUpdated: r.intake_records_updated,
    closedDetectedCount: r.closed_detected_count,
    errorSummary: r.error_summary,
    errorDetails: Array.isArray(r.error_details) ? r.error_details : [],
    durationMs: r.duration_ms,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
  }));
}

export async function getIntegrationMonitoringSummary(
  supabase: SupabaseClient
): Promise<IntegrationMonitoringSummary> {
  const [configsRes, runsRes, itemsRes, intakeRes] = await Promise.all([
    supabase
      .from("source_integration_configs")
      .select("id, is_active, last_success_at"),
    supabase
      .from("source_sync_runs")
      .select(
        `status, requests_made, rate_limit_events, jobs_fetched,
         jobs_eligible_india, jobs_quarantined_ambiguous, jobs_rejected_non_india,
         duplicates_detected, intake_records_created, intake_records_updated, finished_at`
      )
      .order("started_at", { ascending: false })
      .limit(200),
    supabase
      .from("source_ingested_items")
      .select("integration_config_id"),
    supabase
      .from("job_intake_records")
      .select("integration_config_id, intake_status")
      .not("integration_config_id", "is", null),
  ]);

  const configs = (configsRes.data ?? []) as Array<{
    id: string;
    is_active: boolean;
    last_success_at: string | null;
  }>;
  const runs = (runsRes.data ?? []) as Array<{
    status: SyncRunStatus;
    requests_made: number;
    rate_limit_events: number;
    jobs_fetched: number;
    jobs_eligible_india: number;
    jobs_quarantined_ambiguous: number;
    jobs_rejected_non_india: number;
    duplicates_detected: number;
    intake_records_created: number;
    intake_records_updated: number;
    finished_at: string | null;
  }>;
  const items = (itemsRes.data ?? []) as Array<{ integration_config_id: string }>;
  const intakes = (intakeRes.data ?? []) as Array<{
    integration_config_id: string | null;
    intake_status: IntakeStatus;
  }>;

  let successfulRunsCount = 0;
  let failedRunsCount = 0;
  let blockedOrSkippedRunsCount = 0;
  let requestsConsumed = 0;
  let rateLimitEvents = 0;
  let jobsDiscovered = 0;
  let jobsEligibleIndia = 0;
  let jobsQuarantinedAmbiguous = 0;
  let jobsRejectedNonIndia = 0;
  let duplicatesDetected = 0;
  let intakeRecordsCreated = 0;
  let intakeRecordsUpdated = 0;

  for (const run of runs) {
    if (run.status === "succeeded" || run.status === "partial") successfulRunsCount += 1;
    else if (run.status === "failed") failedRunsCount += 1;
    else if (run.status === "blocked" || run.status === "skipped") blockedOrSkippedRunsCount += 1;

    requestsConsumed += run.requests_made ?? 0;
    rateLimitEvents += run.rate_limit_events ?? 0;
    jobsDiscovered += run.jobs_fetched ?? 0;
    jobsEligibleIndia += run.jobs_eligible_india ?? 0;
    jobsQuarantinedAmbiguous += run.jobs_quarantined_ambiguous ?? 0;
    jobsRejectedNonIndia += run.jobs_rejected_non_india ?? 0;
    duplicatesDetected += run.duplicates_detected ?? 0;
    intakeRecordsCreated += run.intake_records_created ?? 0;
    intakeRecordsUpdated += run.intake_records_updated ?? 0;
  }

  let lastSuccessfulSyncAt: string | null = null;
  for (const c of configs) {
    if (
      c.last_success_at &&
      (!lastSuccessfulSyncAt || Date.parse(c.last_success_at) > Date.parse(lastSuccessfulSyncAt))
    ) {
      lastSuccessfulSyncAt = c.last_success_at;
    }
  }

  const byConfigMap = new Map<
    string,
    { configId: string; discoveredCount: number; duplicateIntakeCount: number; awaitingReviewCount: number }
  >();
  for (const c of configs) {
    byConfigMap.set(c.id, {
      configId: c.id,
      discoveredCount: 0,
      duplicateIntakeCount: 0,
      awaitingReviewCount: 0,
    });
  }
  for (const item of items) {
    const bucket = byConfigMap.get(item.integration_config_id);
    if (bucket) bucket.discoveredCount += 1;
  }

  let jobsAwaitingReviewCount = 0;
  for (const intake of intakes) {
    if (
      intake.intake_status === "awaiting_review" ||
      intake.intake_status === "duplicate_flagged" ||
      intake.intake_status === "draft_intake" ||
      intake.intake_status === "extracted"
    ) {
      jobsAwaitingReviewCount += 1;
    }
    if (intake.integration_config_id) {
      const bucket = byConfigMap.get(intake.integration_config_id);
      if (bucket) {
        if (intake.intake_status === "duplicate_flagged") bucket.duplicateIntakeCount += 1;
        if (
          intake.intake_status === "awaiting_review" ||
          intake.intake_status === "duplicate_flagged"
        ) {
          bucket.awaitingReviewCount += 1;
        }
      }
    }
  }

  return {
    activeConnectorsCount: configs.filter((c) => c.is_active).length,
    totalConfiguredCount: configs.length,
    successfulRunsCount,
    failedRunsCount,
    blockedOrSkippedRunsCount,
    requestsConsumed,
    rateLimitEvents,
    jobsDiscovered,
    jobsEligibleIndia,
    jobsQuarantinedAmbiguous,
    jobsRejectedNonIndia,
    duplicatesDetected,
    intakeRecordsCreated,
    intakeRecordsUpdated,
    jobsAwaitingReviewCount,
    lastSuccessfulSyncAt,
    byConfig: Array.from(byConfigMap.values()),
  };
}
