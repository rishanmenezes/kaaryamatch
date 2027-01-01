import type {
  Compensation,
  ConnectorProvider,
  DuplicateDecisionType,
  EmploymentType,
  ExperienceBand,
  GeoEligibilityStatus,
  HiringEventType,
  ImportBatchStatus,
  ImportRowDisposition,
  IntakeStatus,
  IntegrationAuthStatus,
  IntegrationCompatibilityClass,
  IntegrationHealthStatus,
  OpportunityStatus,
  SectorType,
  SourceAccessMethod,
  SourceCategory,
  SourceRedistributionStatus,
  SyncRunStatus,
  SyncRunTrigger,
  WorkMode,
} from "@/types/domain";

const IST_TIME_ZONE = "Asia/Kolkata";

const shortDateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: IST_TIME_ZONE,
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: IST_TIME_ZONE,
});

const monthYearFormatter = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: IST_TIME_ZONE,
});

const inrFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 0,
});

const dayMonthFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  timeZone: IST_TIME_ZONE,
});

export function formatDateIST(isoString: string | null | undefined): string {
  if (!isoString) return "Not specified";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Not specified";
  return shortDateFormatter.format(date);
}

export function formatDayMonthIST(isoString: string | null | undefined): string {
  if (!isoString) return "TBD";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "TBD";
  return dayMonthFormatter.format(date);
}

export function formatDateTimeIST(isoString: string | null | undefined): string {
  if (!isoString) return "Not specified";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Not specified";
  return `${dateTimeFormatter.format(date)} IST`;
}

export function formatMonthYearIST(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Schedule TBD";
  return monthYearFormatter.format(date);
}

function formatLakhs(amountInr: number): string {
  const lakhs = amountInr / 100000;
  return Number.isInteger(lakhs) ? `${lakhs}` : lakhs.toFixed(1).replace(/\.0$/, "");
}

/**
 * Formats compensation strictly from disclosed fields.
 * Never infers or invents salaries when undisclosed.
 */
export function formatCompensation(comp: Compensation): string {
  if (comp.kind === "undisclosed") return "Not disclosed";
  if (comp.kind === "unpaid") return "Unpaid";

  const { minAmount, maxAmount, period } = comp;

  if (period === "annual" && (minAmount !== null || maxAmount !== null)) {
    if (minAmount !== null && maxAmount !== null && minAmount !== maxAmount) {
      return `₹${formatLakhs(minAmount)}–${formatLakhs(maxAmount)} LPA`;
    }
    const single = minAmount ?? maxAmount ?? 0;
    return `₹${formatLakhs(single)} LPA`;
  }

  if (period === "monthly" && (minAmount !== null || maxAmount !== null)) {
    if (minAmount !== null && maxAmount !== null && minAmount !== maxAmount) {
      return `₹${inrFormatter.format(minAmount)}–${inrFormatter.format(maxAmount)}/mo`;
    }
    const single = minAmount ?? maxAmount ?? 0;
    return `₹${inrFormatter.format(single)}/mo`;
  }

  if (period === "hourly" && (minAmount !== null || maxAmount !== null)) {
    if (minAmount !== null && maxAmount !== null && minAmount !== maxAmount) {
      return `₹${inrFormatter.format(minAmount)}–${inrFormatter.format(maxAmount)}/hr`;
    }
    const single = minAmount ?? maxAmount ?? 0;
    return `₹${inrFormatter.format(single)}/hr`;
  }

  if (comp.kind === "pay_scale" && comp.notes) {
    return comp.notes;
  }

  return "Not disclosed";
}

export function formatExperienceRange(
  band: ExperienceBand,
  minYears: number | null,
  maxYears: number | null
): string {
  if (minYears !== null && maxYears !== null) {
    if (minYears === 0 && maxYears === 0) return "Fresher (0 yrs)";
    return `${minYears}–${maxYears} yrs`;
  }
  if (minYears !== null) {
    return minYears === 0 ? "Fresher / 0+ yrs" : `${minYears}+ yrs`;
  }
  if (maxYears !== null) {
    return `Up to ${maxYears} yrs`;
  }
  if (band === "any") {
    return "Not specified";
  }
  return experienceBandLabels[band];
}

export const employmentTypeLabels: Record<EmploymentType, string> = {
  full_time: "Full-time",
  internship: "Internship",
  off_campus: "Off-campus Drive",
  campus_drive: "Campus Recruitment",
  walk_in: "Walk-in Interview",
  apprenticeship: "Apprenticeship",
  graduate_trainee: "Graduate Trainee",
  government: "Government / PSU",
  contract: "Contract",
  part_time: "Part-time",
};

export const workModeLabels: Record<WorkMode, string> = {
  on_site: "On-site",
  hybrid: "Hybrid",
  remote: "Remote",
};

export const experienceBandLabels: Record<ExperienceBand, string> = {
  fresher: "Fresher (0–1 yr)",
  entry_0_2: "Entry (0–2 yrs)",
  mid_2_5: "Mid-level (2–5 yrs)",
  senior_5_plus: "Senior (5+ yrs)",
  any: "Not specified",
};

export const statusLabels: Record<OpportunityStatus, string> = {
  draft: "Draft",
  published: "Open",
  closing_soon: "Closing soon",
  closed: "Closed",
  expired: "Expired",
  archived: "Archived",
};

export const sectorLabels: Record<SectorType, string> = {
  private: "Private sector",
  public_sector: "Public Sector (PSU)",
  government: "Government",
  non_profit: "Non-profit",
};

export const hiringEventTypeLabels: Record<HiringEventType, string> = {
  walk_in: "Walk-in interview",
  off_campus_drive: "Off-campus drive",
  campus_drive: "Campus recruitment",
  application_deadline: "Application deadline",
  exam_date: "Assessment / Exam",
  info_session: "Pre-placement talk",
};

export const accessMethodLabels: Record<SourceAccessMethod, string> = {
  public_api: "Public API",
  authorized_feed: "Authorized Feed",
  licensed_provider: "Licensed Provider",
  employer_integration: "Employer Integration",
  manual_curation: "Manually Curated",
};

export const sourceCategoryLabels: Record<SourceCategory, string> = {
  company_career_page: "Company Career Page",
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
  smartrecruiters: "SmartRecruiters",
  linkedin: "LinkedIn",
  indeed: "Indeed",
  glassdoor: "Glassdoor",
  naukri: "Naukri",
  apna: "Apna",
  foundit: "Foundit",
  internshala: "Internshala",
  government_recruitment: "Government Recruitment",
  other_permitted: "Other Permitted Source",
};

export const redistributionStatusLabels: Record<SourceRedistributionStatus, string> = {
  employer_authorized: "Employer authorized",
  licensed_feed: "Licensed feed",
  public_api_permitted: "Public API with permitted use",
  manual_curation_permitted: "Manual curation permitted",
  link_only_reference: "Link-only reference",
  permission_required: "Permission required",
  restricted_no_republication: "Restricted — no republication",
};

export const intakeStatusLabels: Record<IntakeStatus, string> = {
  draft_intake: "Incomplete intake",
  extracted: "Extracted",
  awaiting_review: "Awaiting review",
  duplicate_flagged: "Duplicate flagged",
  converted: "Converted to opportunity",
  attached_source: "Attached to existing",
  unrelated_confirmed: "Confirmed unrelated",
  archived: "Archived",
};

export const importBatchStatusLabels: Record<ImportBatchStatus, string> = {
  previewed: "Previewed",
  importing: "Importing",
  completed: "Completed",
  completed_with_errors: "Completed with warnings",
  failed: "Failed",
};

export const importRowDispositionLabels: Record<ImportRowDisposition, string> = {
  pending: "Pending",
  imported_intake: "Imported to Intake",
  imported_draft: "Imported as Draft",
  skipped_invalid: "Skipped (invalid)",
  skipped_duplicate: "Skipped (duplicate)",
  attached_source: "Attached source",
};

export const duplicateDecisionLabels: Record<DuplicateDecisionType, string> = {
  attach_source: "Attached source to existing",
  keep_separate: "Kept separate",
  mark_unrelated: "Marked unrelated",
};

export const connectorProviderLabels: Record<ConnectorProvider, string> = {
  greenhouse: "Greenhouse Job Board API",
  lever: "Lever Postings API",
  ashby: "Ashby Public Job Posting API",
  smartrecruiters: "SmartRecruiters Posting API",
  jooble_india: "Jooble India REST API",
  adzuna_india: "Adzuna India API",
  manual_only: "Manual curation only",
};

export const compatibilityClassLabels: Record<IntegrationCompatibilityClass, string> = {
  authorized_api: "Authorized API",
  authorized_employer_integration: "Authorized employer integration",
  licensed_commercial_feed: "Licensed commercial feed",
  public_reference_link_only: "Public reference / link only",
  written_permission_required: "Written permission required",
  restricted_do_not_integrate: "Restricted / do not integrate",
};

export const integrationAuthStatusLabels: Record<IntegrationAuthStatus, string> = {
  not_required: "Not required (public GET)",
  authorized: "Authorized",
  awaiting_authorization: "Awaiting authorization",
  awaiting_credentials: "Awaiting credentials",
  restricted: "Restricted",
};

export const integrationHealthLabels: Record<IntegrationHealthStatus, string> = {
  unknown: "Unchecked",
  healthy: "Healthy",
  degraded: "Degraded",
  unhealthy: "Unhealthy",
  awaiting_credentials: "Awaiting credentials",
  awaiting_authorization: "Awaiting authorization",
  restricted: "Restricted",
};

export const syncRunStatusLabels: Record<SyncRunStatus, string> = {
  running: "Running",
  succeeded: "Succeeded",
  partial: "Partial",
  failed: "Failed",
  blocked: "Blocked by policy",
  skipped: "Skipped",
};

export const syncRunTriggerLabels: Record<SyncRunTrigger, string> = {
  manual: "Manual",
  scheduled: "Scheduled",
  health_check: "Health check",
};

export const geoEligibilityLabels: Record<GeoEligibilityStatus, string> = {
  eligible_india: "India eligible",
  ambiguous_review: "Ambiguous — review geo",
  rejected_non_india: "Rejected (non-India)",
};

export function formatBatches(batches: number[] | null): string {
  if (!batches || batches.length === 0) return "Not specified";
  const sorted = [...batches].sort((a, b) => a - b);
  return sorted.join(", ");
}

export function getDeadlineUrgency(
  deadlineIso: string | null,
  referenceNowMs?: number
): "rolling" | "past" | "urgent" | "upcoming" {
  if (!deadlineIso) return "rolling";
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(deadlineIso.trim())
    ? `${deadlineIso.trim()}T23:59:59+05:30`
    : deadlineIso;
  const targetMs = new Date(normalized).getTime();
  if (Number.isNaN(targetMs)) return "rolling";
  const nowMs = referenceNowMs ?? Date.now();
  const diffDays = (targetMs - nowMs) / (1000 * 60 * 60 * 24);
  if (diffDays < 0) return "past";
  if (diffDays <= 7) return "urgent";
  return "upcoming";
}
