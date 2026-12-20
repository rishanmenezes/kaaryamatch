export type OpportunityStatus =
  | "draft"
  | "published"
  | "closing_soon"
  | "closed"
  | "expired"
  | "archived";

export type EmploymentType =
  | "full_time"
  | "internship"
  | "off_campus"
  | "campus_drive"
  | "walk_in"
  | "apprenticeship"
  | "graduate_trainee"
  | "government"
  | "contract"
  | "part_time";

export type ExperienceBand =
  | "fresher"
  | "entry_0_2"
  | "mid_2_5"
  | "senior_5_plus"
  | "any";

export type WorkMode = "on_site" | "hybrid" | "remote";

export type CompensationPeriod = "annual" | "monthly" | "hourly";

export type CompensationKind =
  | "salary_range"
  | "stipend_range"
  | "pay_scale"
  | "unpaid"
  | "undisclosed";

export type SourceAccessMethod =
  | "public_api"
  | "authorized_feed"
  | "licensed_provider"
  | "employer_integration"
  | "manual_curation";

export type SourceCategory =
  | "company_career_page"
  | "greenhouse"
  | "lever"
  | "ashby"
  | "smartrecruiters"
  | "linkedin"
  | "indeed"
  | "glassdoor"
  | "naukri"
  | "apna"
  | "foundit"
  | "internshala"
  | "government_recruitment"
  | "other_permitted";

export type SourceRedistributionStatus =
  | "employer_authorized"
  | "licensed_feed"
  | "public_api_permitted"
  | "manual_curation_permitted"
  | "link_only_reference"
  | "permission_required"
  | "restricted_no_republication";

export type IntakeStatus =
  | "draft_intake"
  | "extracted"
  | "awaiting_review"
  | "duplicate_flagged"
  | "converted"
  | "attached_source"
  | "unrelated_confirmed"
  | "archived";

export type ImportBatchStatus =
  | "previewed"
  | "importing"
  | "completed"
  | "completed_with_errors"
  | "failed";

export type ImportRowDisposition =
  | "pending"
  | "imported_intake"
  | "imported_draft"
  | "skipped_invalid"
  | "skipped_duplicate"
  | "attached_source";

export type DuplicateDecisionType =
  | "attach_source"
  | "keep_separate"
  | "mark_unrelated";

export type HiringEventType =
  | "walk_in"
  | "off_campus_drive"
  | "campus_drive"
  | "application_deadline"
  | "exam_date"
  | "info_session";

export type SectorType = "private" | "public_sector" | "government" | "non_profit";

export type AdminRole = "super_admin" | "curator" | "reviewer";

export interface Location {
  id: string;
  slug: string;
  city: string;
  state: string;
  country: "IN";
  region: "North" | "South" | "East" | "West" | "Central" | "North-East" | "Pan-India";
  isRemoteProxy: boolean;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
}

export interface Skill {
  id: string;
  slug: string;
  name: string;
  domain: string;
}

export interface JobSource {
  id: string;
  slug: string;
  name: string;
  accessMethod: SourceAccessMethod;
  sourceCategory?: SourceCategory;
  redistributionStatus?: SourceRedistributionStatus;
  lastPermissionsReviewAt?: string | null;
  websiteUrl: string;
  attributionLabel: string;
  termsReferenceUrl?: string | null;
  isActive: boolean;
  /** Clearly marks fictional/illustrative sources used only in sample mode. */
  isSample?: boolean;
}

/**
 * A single opportunity may appear on multiple permitted platforms.
 * SourceReference keeps source attribution decoupled from the canonical
 * opportunity record and stores the original application destination.
 */
export interface SourceReference {
  id: string;
  opportunityId: string;
  sourceId: string;
  externalJobId: string | null;
  sourceUrl: string;
  applicationUrl: string;
  isPrimary: boolean;
  sourcePostedAt?: string | null;
  notes?: string | null;
  discoveredAt: string; // ISO-8601 timestamp
  lastVerifiedAt: string; // ISO-8601 timestamp
}

export interface OpportunityStatusHistory {
  id: string;
  opportunityId: string;
  fromStatus: OpportunityStatus | null;
  toStatus: OpportunityStatus;
  reason: string | null;
  changedAt: string; // ISO-8601 timestamp
  changedByAdminId: string | null;
}

/**
 * Non-sensitive status timeline entry safe for public display.
 * Excludes internal admin IDs and private moderation reasons.
 */
export interface PublicStatusTimelineEntry {
  id: string;
  opportunityId: string;
  fromStatus: OpportunityStatus | null;
  toStatus: OpportunityStatus;
  changedAt: string;
}

export interface Company {
  id: string;
  slug: string;
  name: string;
  sector: SectorType;
  industry: string;
  description: string;
  headquartersCity: string;
  headquartersState: string;
  officeLocationSlugs: string[];
  companySizeLabel: string | null;
  logoUrl?: string | null;
  careersUrl: string | null;
  websiteUrl: string | null;
  isVerified: boolean;
  isSample?: boolean;
}

export interface Compensation {
  kind: CompensationKind;
  currency: "INR";
  minAmount: number | null;
  maxAmount: number | null;
  fixedPayInr?: number | null;
  variablePayInr?: number | null;
  period: CompensationPeriod | null;
  notes: string | null;
}

export interface Opportunity {
  id: string;
  slug: string;
  companyId: string;
  title: string;
  summary: string;
  description: string[];
  responsibilities: string[];
  requiredSkillSlugs: string[];
  preferredSkillSlugs: string[];
  education: string[] | null;
  acceptedBranches?: string[] | null;
  graduationBatches: number[] | null;
  academicRequirements?: string | null;
  backlogPolicy?: string | null;
  eligibilityNotes: string[] | null;
  experienceBand: ExperienceBand;
  minExperienceYears: number | null;
  maxExperienceYears: number | null;
  compensation: Compensation;
  locationSlugs: string[];
  workMode: WorkMode;
  employmentType: EmploymentType;
  categorySlug: string;
  status: OpportunityStatus;
  applicationDeadline: string | null; // ISO-8601 date or timestamp; null if rolling/undisclosed
  applicationInstructions: string[];
  officialApplicationUrl: string | null;
  vacancyCount: number | null; // Never fabricate; null when undisclosed
  originalPostedAt?: string | null; // Date published on the original source, if known
  firstDiscoveredAt: string; // ISO-8601 timestamp
  lastVerifiedAt: string; // ISO-8601 timestamp
  needsReverification?: boolean;
  verificationNotes?: string | null;
  isSample?: boolean;
}

export interface HiringEvent {
  id: string;
  slug: string;
  title: string;
  companyId: string;
  opportunityId: string | null;
  eventType: HiringEventType;
  locationSlug: string;
  venueDetails: string | null;
  startsAt: string; // ISO-8601 timestamp
  endsAt: string | null; // ISO-8601 timestamp
  registrationUrl: string | null;
  notes: string | null;
  isSample?: boolean;
}

/**
 * Private administrator account entity.
 * Never serialized into public client payloads.
 */
export interface AdminAccount {
  id: string;
  authUserId?: string | null;
  email: string;
  role: AdminRole;
  isActive: boolean;
  mfaRequired: boolean;
  createdAt: string;
  lastSignInAt: string | null;
}

/* -------------------------------------------------------------------------- */
/* Hydrated view models returned by repositories to App Router pages          */
/* -------------------------------------------------------------------------- */

export interface HydratedSourceReference extends SourceReference {
  source: JobSource;
}

export interface OpportunityCardView {
  id: string;
  slug: string;
  title: string;
  summary: string;
  company: Pick<
    Company,
    "id" | "slug" | "name" | "industry" | "sector" | "logoUrl" | "isVerified" | "isSample"
  >;
  category: Category | null;
  locations: Location[];
  workMode: WorkMode;
  employmentType: EmploymentType;
  experienceBand: ExperienceBand;
  minExperienceYears: number | null;
  maxExperienceYears: number | null;
  graduationBatches: number[] | null;
  education?: string[] | null;
  acceptedBranches?: string[] | null;
  academicRequirements?: string | null;
  backlogPolicy?: string | null;
  compensation: Compensation;
  requiredSkills: Skill[];
  preferredSkills?: Skill[];
  status: OpportunityStatus;
  applicationDeadline: string | null;
  originalPostedAt?: string | null;
  firstDiscoveredAt: string;
  lastVerifiedAt: string;
  primarySource: HydratedSourceReference | null;
  sourceCount: number;
  sourceNames: string[];
  sourceLinks?: Array<{
    id: string;
    sourceSlug: string;
    sourceName: string;
    sourceUrl: string;
    applicationUrl: string;
    isPrimary: boolean;
  }>;
  officialApplicationUrl?: string | null;
  needsReverification?: boolean;
  /** Optional rounded approximate distance returned only during nearby searches. */
  distanceKm?: number | null;
  distancePrecision?: "exact_workplace" | "locality" | "city_center" | "postal_code" | null;
  isSample: boolean;
}

export interface OpportunityDetailView {
  opportunity: Opportunity;
  company: Company;
  category: Category | null;
  locations: Location[];
  requiredSkills: Skill[];
  preferredSkills: Skill[];
  sourceReferences: HydratedSourceReference[];
  statusHistory: OpportunityStatusHistory[];
  relatedEvents: HiringEventView[];
  similarOpportunities: OpportunityCardView[];
}

export interface CompanyDirectoryItem {
  company: Company;
  officeLocations: Location[];
  activeOpportunityCount: number;
  upcomingEventCount: number;
  industries: string[];
}

export interface CompanyProfileView {
  company: Company;
  officeLocations: Location[];
  opportunities: OpportunityCardView[];
  upcomingEvents: HiringEventView[];
}

export interface HiringEventView {
  event: HiringEvent;
  company: Pick<Company, "id" | "slug" | "name" | "industry" | "sector" | "isSample">;
  location: Location | null;
  opportunity: Pick<Opportunity, "id" | "slug" | "title" | "employmentType"> | null;
}

export type DataSourceMode = "sample" | "empty" | "supabase";

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/* -------------------------------------------------------------------------- */
/* Private Admin CMS view models                                              */
/* -------------------------------------------------------------------------- */

export interface AdminDashboardStats {
  publishedCount: number;
  closingSoonCount: number;
  draftCount: number;
  needsVerificationCount: number;
  closedCount: number;
  companyCount: number;
  activeSourceCount: number;
  addedTodayCount?: number;
  pendingIntakeCount?: number;
  awaitingReviewCount?: number;
  duplicateFlaggedCount?: number;
  verificationDueTodayCount?: number;
  overdueVerificationCount?: number;
  deadlinesApproachingCount?: number;
  recentlyClosedCount?: number;
  requiresCorrectionCount?: number;
  destinationInaccessibleCount?: number;
  bySource?: Array<{
    sourceId: string;
    sourceName: string;
    sourceCategory: SourceCategory;
    redistributionStatus: SourceRedistributionStatus;
    discoveredCount: number;
  }>;
}

export interface AdminOpportunityListItem {
  id: string;
  slug: string;
  title: string;
  companyId: string;
  companyName: string;
  employmentType: EmploymentType;
  workMode: WorkMode;
  status: OpportunityStatus;
  needsReverification: boolean;
  verificationIntervalDays?: number;
  nextVerificationDueAt?: string | null;
  sourceUpdatedAt?: string | null;
  requiresCorrection?: boolean;
  destinationInaccessible?: boolean;
  destinationCheckedAt?: string | null;
  verificationNotes?: string | null;
  locationNames: string[];
  sourceCount: number;
  applicationDeadline: string | null;
  originalPostedAt: string | null;
  firstDiscoveredAt: string;
  lastVerifiedAt: string;
  updatedAt: string;
}

export interface DuplicateMatchCandidate {
  opportunityId: string;
  title: string;
  companyId: string;
  companyName: string;
  status: OpportunityStatus;
  employmentType?: EmploymentType;
  confidence: "high" | "medium";
  score?: number;
  signals?: Array<
    | "requisition_id"
    | "url"
    | "company_title"
    | "location"
    | "description"
    | "employment_type"
  >;
  reasons: string[];
}

export interface SourcePermissionReview {
  id: string;
  sourceId: string;
  sourceCategory: SourceCategory;
  redistributionStatus: SourceRedistributionStatus;
  termsUrlChecked: string | null;
  adminNotes: string | null;
  reviewedByAdminId: string | null;
  reviewedAt: string;
}

export interface DuplicateAuditEvent {
  id: string;
  intakeRecordId: string | null;
  importRowId: string | null;
  targetOpportunityId: string | null;
  sourceReferenceId: string | null;
  decision: DuplicateDecisionType;
  reason: string | null;
  decidedByAdminId: string | null;
  decidedAt: string;
}

export interface JobIntakeRecord {
  id: string;
  title: string | null;
  companyId: string | null;
  companyName: string | null;
  proposedCompanyName: string | null;
  sourceId: string | null;
  sourceName: string | null;
  sourceCategory: SourceCategory | null;
  redistributionStatus: SourceRedistributionStatus | null;
  sourceUrl: string | null;
  officialApplicationUrl: string | null;
  externalJobId: string | null;
  employmentType: EmploymentType | null;
  workMode: WorkMode | null;
  locationText: string | null;
  locationIds: string[];
  rawDescription: string;
  adminNotes: string | null;
  intakeStatus: IntakeStatus;
  extractedPayload: Record<string, unknown> | null;
  evidenceMap: Record<string, { value: string; excerpt: string; origin: "explicit" | "inferred" }> | null;
  confirmationFields: string[];
  duplicateMatches: DuplicateMatchCandidate[];
  linkedOpportunityId: string | null;
  importBatchId: string | null;
  integrationConfigId?: string | null;
  syncRunId?: string | null;
  geoEligibility?: GeoEligibilityStatus | null;
  geoReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface JobImportBatchSummary {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  sourceId: string | null;
  sourceName: string | null;
  columnMapping: Record<string, string>;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  unknownCompanyRows: number;
  importedRows: number;
  status: ImportBatchStatus;
  errorSummary: Array<{ rowNumber: number; message: string }>;
  createdAt: string;
  completedAt: string | null;
}

export interface JobImportRowRecord {
  id: string;
  batchId: string;
  rowNumber: number;
  rawData: Record<string, string>;
  mappedData: Record<string, unknown>;
  validationErrors: string[];
  duplicateMatches: DuplicateMatchCandidate[];
  unknownCompany: boolean;
  disposition: ImportRowDisposition;
  intakeRecordId: string | null;
  opportunityId: string | null;
  createdAt: string;
}

/* -------------------------------------------------------------------------- */
/* Milestone 5: Authorized Job Source Integration Engine types                */
/* -------------------------------------------------------------------------- */

export type ConnectorProvider =
  | "greenhouse"
  | "lever"
  | "ashby"
  | "smartrecruiters"
  | "jooble_india"
  | "adzuna_india"
  | "manual_only";

export type IntegrationCompatibilityClass =
  | "authorized_api"
  | "authorized_employer_integration"
  | "licensed_commercial_feed"
  | "public_reference_link_only"
  | "written_permission_required"
  | "restricted_do_not_integrate";

export type IntegrationAuthStatus =
  | "not_required"
  | "authorized"
  | "awaiting_authorization"
  | "awaiting_credentials"
  | "restricted";

export type SyncRunStatus =
  | "running"
  | "succeeded"
  | "partial"
  | "failed"
  | "blocked"
  | "skipped";

export type SyncRunTrigger = "manual" | "scheduled" | "health_check";

export type GeoEligibilityStatus =
  | "eligible_india"
  | "ambiguous_review"
  | "rejected_non_india";

export type IntegrationHealthStatus =
  | "unknown"
  | "healthy"
  | "degraded"
  | "unhealthy"
  | "awaiting_credentials"
  | "awaiting_authorization"
  | "restricted";

export interface SourceIntegrationConfig {
  id: string;
  sourceId: string;
  sourceName: string | null;
  sourceCategory: SourceCategory | null;
  redistributionStatus: SourceRedistributionStatus | null;
  companyId: string | null;
  companyName: string | null;
  provider: ConnectorProvider;
  displayLabel: string;
  boardIdentifier: string | null;
  regionVariant: "global" | "eu" | "in";
  publicBoardUrl: string | null;
  authorizationMethod: string | null;
  authorizationStatus: IntegrationAuthStatus;
  authorizationConfirmedAt: string | null;
  termsUrl: string | null;
  retainRawPayload: boolean;
  allowFullDescription: boolean;
  syncIntervalMinutes: number;
  maxPagesPerRun: number;
  isActive: boolean;
  nextScheduledSyncAt: string | null;
  lastSyncAt: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastErrorMessage: string | null;
  lastHealthStatus: IntegrationHealthStatus;
  lastHealthCheckedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SourceSyncRunRecord {
  id: string;
  integrationConfigId: string;
  integrationLabel: string | null;
  sourceId: string | null;
  provider: ConnectorProvider;
  triggerType: SyncRunTrigger;
  status: SyncRunStatus;
  requestsMade: number;
  rateLimitEvents: number;
  pagesFetched: number;
  jobsFetched: number;
  jobsEligibleIndia: number;
  jobsQuarantinedAmbiguous: number;
  jobsRejectedNonIndia: number;
  jobsExcludedUnpublished: number;
  duplicatesDetected: number;
  intakeRecordsCreated: number;
  intakeRecordsUpdated: number;
  closedDetectedCount: number;
  errorSummary: string | null;
  errorDetails: Array<{ stage: string; message: string; externalJobId?: string }>;
  durationMs: number | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface IntegrationMonitoringSummary {
  activeConnectorsCount: number;
  totalConfiguredCount: number;
  successfulRunsCount: number;
  failedRunsCount: number;
  blockedOrSkippedRunsCount: number;
  requestsConsumed: number;
  rateLimitEvents: number;
  jobsDiscovered: number;
  jobsEligibleIndia: number;
  jobsQuarantinedAmbiguous: number;
  jobsRejectedNonIndia: number;
  duplicatesDetected: number;
  intakeRecordsCreated: number;
  intakeRecordsUpdated: number;
  jobsAwaitingReviewCount: number;
  lastSuccessfulSyncAt: string | null;
  byConfig: Array<{
    configId: string;
    discoveredCount: number;
    duplicateIntakeCount: number;
    awaitingReviewCount: number;
  }>;
}

export interface ProviderCredentialStatus {
  provider: ConnectorProvider;
  configured: boolean;
  requiresCredentials: boolean;
  envHint: string;
  note: string;
}
