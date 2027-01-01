"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { EMPLOYMENT_TYPES, WORK_MODES } from "@/lib/filters";
import {
  getAiExtractionConfig,
  getSupabasePublicConfig,
  isAdminAuthEnabled,
} from "@/lib/env";
import { createSupabaseAuthServerClient } from "@/lib/supabase/server";
import {
  getAdminSession,
  getFreshAdminSession,
  requireAdminActionAccess,
  requireAdminMfaActionAccess,
} from "@/lib/admin-auth";
import {
  adminLoginSchema,
  adminSetPasswordSchema,
  adminTotpVerifySchema,
  companyFormSchema,
  duplicateDecisionSchema,
  intakeRecordFormSchema,
  jobSourceFormSchema,
  opportunityFormSchema,
  sourceIntegrationConfigSchema,
  sourceReferenceSchema,
  verificationUpdateSchema,
} from "@/lib/validation/admin-schemas";
import { findPotentialDuplicates } from "@/lib/duplicate-detection";
import {
  getSourceIntegrationConfigWithRuntime,
  listDuplicateProbeRecords,
  listJobImportRows,
} from "@/lib/repositories/admin-repository";
import {
  getConnector,
  getProviderCredentialStatuses,
} from "@/lib/integrations/registry";
import { isProviderRestrictedCategory } from "@/lib/integrations/compatibility-matrix";
import { runIngestionPipeline, type IngestionPipelineResult } from "@/lib/integrations/ingestion-pipeline";
import { createSupabaseIngestionPersistence } from "@/lib/integrations/supabase-persistence";
import { computeNextScheduledSyncAt } from "@/lib/integrations/scheduler";
import { sanitizeProviderError } from "@/lib/integrations/http-client";
import {
  runJobDescriptionExtraction,
  type ExtractionExecutionResult,
} from "@/lib/intelligence/extraction-engine";
import {
  validateCsvImportRows,
  type CsvColumnMapping,
} from "@/lib/intelligence/csv-import";
import {
  computeNextVerificationDueAt,
  isExplicitClosureStatus,
} from "@/lib/intelligence/verification";
import { evaluateIntakeSourcePolicy } from "@/lib/intelligence/source-governance";
import { getConfiguredEmailProvider } from "@/lib/notifications/supabase-store";
import { buildAdminTestEmail } from "@/lib/notifications/templates";
import { maskEmailForLog } from "@/lib/notifications/tokens";
import { formatDateTimeIST } from "@/lib/formatters";
import { adminTestEmailSchema } from "@/lib/notifications/schemas";
import { siteConfig } from "@/config/site";
import { slugify } from "@/lib/utils";
import { buildCanonicalOpportunitySlug } from "@/lib/canonical-url";
import { resolveManualLocationQuery } from "@/lib/geo/geocoder";
import type { LocationPrecisionLevel } from "@/lib/geo/distance";
import type {
  DuplicateMatchCandidate,
  EmploymentType,
  IntakeStatus,
  OpportunityStatus,
  SourceCategory,
  SourceRedistributionStatus,
  WorkMode,
} from "@/types/domain";

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  data?: T;
}

function formatAdminDbError(
  error: { code?: string | null; message?: string | null } | null | undefined,
  fallback: string
): string {
  if (!error) return fallback;
  const code = error.code ?? "";
  if (code) {
    console.error("Admin action DB error:", code);
  }
  switch (code) {
    case "23505":
      return "A record with this unique identifier already exists.";
    case "23503":
      return "This record references missing or related data and cannot be updated.";
    case "42501":
      return "You do not have permission to perform this action. Please re-verify your session.";
    case "22P02":
      return "One or more fields have an invalid format.";
    case "PGRST202":
    case "42883":
      return "This feature is not enabled in the database yet.";
    default:
      return fallback;
  }
}

function revalidatePublicCatalog(extraPaths: string[] = []) {
  const paths = [
    "/",
    "/jobs",
    "/internships",
    "/off-campus",
    "/walk-in-jobs",
    "/companies",
    "/sitemap.xml",
    "/admin",
    "/admin/intake",
    "/admin/imports",
    "/admin/jobs",
    "/admin/companies",
    "/admin/sources",
    "/admin/verification",
    ...extraPaths,
  ];
  for (const path of paths) {
    revalidatePath(path);
  }
}

/* -------------------------------------------------------------------------- */
/* Administrator Authentication                                               */
/* -------------------------------------------------------------------------- */

export async function adminSignInAction(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  if (!isAdminAuthEnabled()) {
    return { ok: false, error: "Administrator sign-in is currently disabled." };
  }

  if (!getSupabasePublicConfig()) {
    return {
      ok: false,
      error: "Administrator sign-in is currently unavailable.",
    };
  }

  const parsed = adminLoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "Enter a valid administrator email and password.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseAuthServerClient();
  if (!supabase) {
    return { ok: false, error: "Administrator sign-in is currently unavailable." };
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    // Deliberately generic error to avoid user enumeration.
    return { ok: false, error: "Invalid administrator credentials." };
  }

  // Immediately verify allowlist + active status + MFA state BEFORE granting CMS entry.
  const verified = await getAdminSession();
  if (!verified.authorized) {
    if (verified.reason === "mfa_required") {
      redirect("/admin/mfa");
    }

    await supabase.auth.signOut();
    return {
      ok: false,
      error:
        verified.reason === "inactive"
          ? "This administrator account has been deactivated."
          : "This account is not authorized to access the administration console.",
    };
  }

  redirect("/admin");
}

export async function adminSignOutAction(): Promise<void> {
  const supabase = await createSupabaseAuthServerClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  redirect("/admin/login");
}

/**
 * Completes a private administrator invitation (or password reset) link by
 * exchanging the one-time Auth code / session tokens into HttpOnly cookies,
 * confirming the account is an active allowlisted admin BEFORE setting the
 * password, and redirecting directly into TOTP MFA setup (`/admin/mfa`).
 */
export async function acceptAdminInviteAndSetPasswordAction(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  if (!isAdminAuthEnabled()) {
    return {
      ok: false,
      error: "Administrator access is currently disabled on this server.",
    };
  }

  if (!getSupabasePublicConfig()) {
    return {
      ok: false,
      error: "Administrator setup is currently unavailable.",
    };
  }

  const parsed = adminSetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
    code: String(formData.get("code") ?? ""),
    accessToken: String(formData.get("accessToken") ?? ""),
    refreshToken: String(formData.get("refreshToken") ?? ""),
  });

  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    return {
      ok: false,
      error:
        fieldErrors.code?.[0] ??
        fieldErrors.password?.[0] ??
        fieldErrors.confirmPassword?.[0] ??
        "Check your password and try again.",
      fieldErrors,
    };
  }

  const supabase = await createSupabaseAuthServerClient();
  if (!supabase) {
    return { ok: false, error: "Administrator setup is currently unavailable." };
  }

  if (parsed.data.code) {
    const { error: codeError } = await supabase.auth.exchangeCodeForSession(
      parsed.data.code
    );
    if (codeError) {
      return {
        ok: false,
        error: "This invitation link is invalid or has expired.",
      };
    }
  } else if (parsed.data.accessToken && parsed.data.refreshToken) {
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: parsed.data.accessToken,
      refresh_token: parsed.data.refreshToken,
    });
    if (sessionError) {
      return {
        ok: false,
        error: "This invitation link is invalid or has expired.",
      };
    }
  } else {
    return {
      ok: false,
      error:
        "Open the private invitation or recovery link in this browser to set your password.",
    };
  }

  // Strictly verify the invited user belongs to an active allowlisted admin row
  // before letting them set a password.
  const sessionCheck = await getAdminSession();
  const isAuthorizedPreMfa =
    sessionCheck.authorized ||
    (sessionCheck.reason === "mfa_required" && Boolean(sessionCheck.mfaContext));

  if (!isAuthorizedPreMfa) {
    await supabase.auth.signOut();
    return {
      ok: false,
      error:
        sessionCheck.reason === "unauthenticated"
          ? "Open the private invitation email link in this browser to set your password."
          : "This account is not authorized as an active administrator.",
    };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (updateError) {
    return {
      ok: false,
      error: "Could not save your password. Try again or request a fresh invite link.",
    };
  }

  if (sessionCheck.authorized) {
    redirect("/admin");
  }
  redirect("/admin/mfa");
}

/* -------------------------------------------------------------------------- */
/* Administrator TOTP MFA (AAL2 Enforcement)                                  */
/* -------------------------------------------------------------------------- */

export interface EnrolledTotpPayload {
  factorId: string;
  qrCodeDataUrl: string;
  secret: string;
  uri: string;
}

function normalizeQrDataUrl(rawQr: string): string {
  const trimmed = rawQr.trim();
  if (trimmed.startsWith("data:image/")) {
    return trimmed;
  }
  if (trimmed.startsWith("<svg")) {
    return `data:image/svg+xml;utf8,${encodeURIComponent(trimmed)}`;
  }
  return "";
}

/**
 * Starts TOTP authenticator enrollment strictly for an active, allowlisted
 * administrator who has not yet verified a TOTP factor. Unverified factors are
 * cleaned up explicitly rather than treated as valid MFA.
 */
export async function startAdminTotpEnrollmentAction(): Promise<
  ActionResult<EnrolledTotpPayload>
> {
  const guard = await requireAdminMfaActionAccess();
  if (!guard.ok) {
    return { ok: false, error: guard.error };
  }

  const { supabase, email } = guard.ctx;
  const { data: factorsData, error: listError } =
    await supabase.auth.mfa.listFactors();

  if (listError) {
    return {
      ok: false,
      error: "Unable to inspect authenticator factors. Please try again.",
    };
  }

  const verifiedTotp = (factorsData?.totp ?? []).filter(
    (f) => f.status === "verified"
  );
  if (verifiedTotp.length > 0) {
    return {
      ok: false,
      error:
        "A verified authenticator is already enrolled. Refresh this page to enter your 6-digit verification code.",
    };
  }

  // Clean up any stale unverified TOTP factors so repeated setup attempts succeed.
  const staleUnverified = (factorsData?.all ?? []).filter(
    (f) => f.factor_type === "totp" && f.status !== "verified"
  );
  for (const stale of staleUnverified) {
    await supabase.auth.mfa.unenroll({ factorId: stale.id });
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `KaaryaMatch Admin (${email})`,
  });

  if (error || !data || data.type !== "totp") {
    return {
      ok: false,
      error: "Could not start authenticator setup. Clear any incomplete setup and try again.",
    };
  }

  const qrCodeDataUrl = normalizeQrDataUrl(data.totp.qr_code);
  if (!qrCodeDataUrl) {
    return {
      ok: false,
      error: "Authenticator QR code could not be rendered safely.",
    };
  }

  return {
    ok: true,
    data: {
      factorId: data.id,
      qrCodeDataUrl,
      secret: data.totp.secret,
      uri: data.totp.uri,
    },
  };
}

/**
 * Removes incomplete (unverified) TOTP enrollment factors for the signed-in
 * active administrator so setup can be restarted cleanly. Never unenrolls a
 * verified factor from an AAL1 session.
 */
export async function resetUnverifiedTotpFactorsAction(): Promise<ActionResult> {
  const guard = await requireAdminMfaActionAccess();
  if (!guard.ok) {
    return { ok: false, error: guard.error };
  }

  const { supabase } = guard.ctx;
  const { data: factorsData, error: listError } =
    await supabase.auth.mfa.listFactors();

  if (listError) {
    return { ok: false, error: "Could not inspect MFA factors." };
  }

  const unverified = (factorsData?.all ?? []).filter(
    (f) => f.factor_type === "totp" && f.status !== "verified"
  );

  for (const factor of unverified) {
    const { error: unenrollError } = await supabase.auth.mfa.unenroll({
      factorId: factor.id,
    });
    if (unenrollError) {
      return {
        ok: false,
        error: "Unable to clear an incomplete enrollment factor.",
      };
    }
  }

  revalidatePath("/admin/mfa");
  return { ok: true };
}

/**
 * Verifies a 6-digit TOTP code for either completing enrollment or passing a
 * login challenge, upgrading the HttpOnly Supabase session cookie to AAL2.
 */
export async function verifyAdminTotpAction(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const guard = await requireAdminMfaActionAccess();
  if (!guard.ok) {
    if (guard.alreadyVerified) {
      redirect("/admin");
    }
    return { ok: false, error: guard.error };
  }

  const parsed = adminTotpVerifySchema.safeParse({
    factorId: formData.get("factorId"),
    code: String(formData.get("code") ?? "").replace(/\s+/g, ""),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.flatten().fieldErrors.code?.[0] ??
        "Enter a valid 6-digit verification code.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { supabase } = guard.ctx;

  // Confirm the submitted factor belongs to the current administrator.
  const { data: factorsData, error: listError } =
    await supabase.auth.mfa.listFactors();
  if (listError) {
    return { ok: false, error: "Unable to verify authenticator state." };
  }

  const ownedFactor = (factorsData?.all ?? []).find(
    (f) => f.id === parsed.data.factorId && f.factor_type === "totp"
  );
  if (!ownedFactor) {
    return {
      ok: false,
      error: "Authenticator factor not found for this account. Please retry setup.",
    };
  }

  const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
    factorId: ownedFactor.id,
    code: parsed.data.code,
  });

  if (verifyError) {
    return {
      ok: false,
      error: "Invalid or expired verification code. Check your authenticator app and try again.",
    };
  }

  // Re-verify full AAL2 admin session WITHOUT per-request cache so the fresh
  // AAL2 claim from challengeAndVerify() is observed immediately.
  const upgraded = await getFreshAdminSession();
  if (!upgraded.authorized) {
    return {
      ok: false,
      error: "Two-factor verification could not be completed. Please sign in again.",
    };
  }

  revalidatePath("/admin");
  redirect("/admin");
}

/* -------------------------------------------------------------------------- */
/* Companies Management                                                       */
/* -------------------------------------------------------------------------- */

export async function upsertCompanyAction(
  rawInput: unknown
): Promise<ActionResult<{ id: string; slug: string }>> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const parsed = companyFormSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const input = parsed.data;
  const { supabase } = guard.ctx;

  const payload = {
    name: input.name,
    slug: input.slug,
    sector: input.sector,
    industry: input.industry,
    description: input.description,
    headquarters_city: input.headquartersCity,
    headquarters_state: input.headquartersState,
    company_size_label: input.companySizeLabel,
    logo_url: input.logoUrl,
    website_url: input.websiteUrl,
    careers_url: input.careersUrl,
    is_verified: input.isVerified,
  };

  let companyId = input.id ?? null;

  if (companyId) {
    const { error } = await supabase
      .from("companies")
      .update(payload)
      .eq("id", companyId);
    if (error) {
      return { ok: false, error: formatAdminDbError(error, "Failed to update company.") };
    }
  } else {
    const { data, error } = await supabase
      .from("companies")
      .insert(payload)
      .select("id")
      .single();
    if (error || !data) {
      return {
        ok: false,
        error: formatAdminDbError(error, "Failed to create company."),
      };
    }
    companyId = data.id as string;
  }

  // Sync office locations
  await supabase.from("company_locations").delete().eq("company_id", companyId);
  if (input.locationIds.length > 0) {
    const { error: locErr } = await supabase.from("company_locations").insert(
      input.locationIds.map((locationId) => ({
        company_id: companyId,
        location_id: locationId,
      }))
    );
    if (locErr) {
      return {
        ok: false,
        error: formatAdminDbError(locErr, "Company saved, but updating locations failed."),
      };
    }
  }

  revalidatePublicCatalog([`/companies/${input.slug}`]);
  return { ok: true, data: { id: companyId, slug: input.slug } };
}

/* -------------------------------------------------------------------------- */
/* Opportunities Publishing Workflow                                          */
/* -------------------------------------------------------------------------- */

export async function checkPotentialDuplicatesAction(probe: {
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
}): Promise<ActionResult<DuplicateMatchCandidate[]>> {
  const guard = await requireAdminActionAccess();
  if (!guard.ok) return { ok: false, error: guard.error };

  const records = await listDuplicateProbeRecords(guard.ctx.supabase);
  const matches = findPotentialDuplicates(probe, records);
  return { ok: true, data: matches };
}

export async function upsertOpportunityAction(
  rawInput: unknown
): Promise<ActionResult<{ id: string; slug: string }>> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const parsed = opportunityFormSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted validation errors.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const input = parsed.data;
  const { supabase, session } = guard.ctx;

  let previousStatus: OpportunityStatus | null = null;
  let existingSlug: string | null = null;
  if (input.id) {
    const { data: existing } = await supabase
      .from("opportunities")
      .select("status, slug")
      .eq("id", input.id)
      .maybeSingle();
    previousStatus = (existing?.status as OpportunityStatus | undefined) ?? null;
    existingSlug = (existing?.slug as string | undefined) ?? null;
  }

  if (
    previousStatus !== input.status &&
    isExplicitClosureStatus(input.status) &&
    !input.statusChangeReason?.trim()
  ) {
    return {
      ok: false,
      error:
        "Provide an explicit confirmation reason before saving an opportunity as closed or expired.",
    };
  }

  const nowIso = new Date().toISOString();
  const isAlreadyPublishedHistory =
    previousStatus !== null && previousStatus !== "draft";

  let canonicalId = input.id ?? null;
  let finalSlug = input.slug;
  if (canonicalId && isAlreadyPublishedHistory && existingSlug) {
    // Once ever published, canonical slug is immutable regardless of title edits.
    finalSlug = existingSlug;
  } else if (!canonicalId) {
    canonicalId = crypto.randomUUID();
    const { data: compRow } = await supabase
      .from("companies")
      .select("name")
      .eq("id", input.companyId)
      .maybeSingle();
    finalSlug = buildCanonicalOpportunitySlug({
      id: canonicalId,
      title: input.title,
      companyName: (compRow?.name as string | undefined) ?? null,
    });
  }

  const payload = {
    company_id: input.companyId,
    category_id: input.categoryId,
    title: input.title,
    slug: finalSlug,
    summary: input.summary,
    description_paragraphs: input.descriptionParagraphs,
    responsibilities: input.responsibilities,
    education: input.education.length > 0 ? input.education : null,
    accepted_branches:
      input.acceptedBranches.length > 0 ? input.acceptedBranches : null,
    graduation_batches:
      input.graduationBatches.length > 0 ? input.graduationBatches : null,
    academic_requirements: input.academicRequirements,
    backlog_policy: input.backlogPolicy,
    eligibility_notes:
      input.eligibilityNotes.length > 0 ? input.eligibilityNotes : null,
    experience_band: input.experienceBand,
    min_experience_years: input.minExperienceYears,
    max_experience_years: input.maxExperienceYears,
    compensation_kind: input.compensationKind,
    compensation_currency: "INR",
    compensation_min: input.compensationMin,
    compensation_max: input.compensationMax,
    fixed_pay_inr: input.fixedPayInr,
    variable_pay_inr: input.variablePayInr,
    compensation_period: input.compensationPeriod ?? null,
    compensation_notes: input.compensationNotes,
    work_mode: input.workMode,
    employment_type: input.employmentType,
    status: input.status,
    application_deadline: input.applicationDeadline
      ? new Date(input.applicationDeadline).toISOString()
      : null,
    original_posted_at: input.originalPostedAt
      ? new Date(input.originalPostedAt).toISOString()
      : null,
    application_instructions: input.applicationInstructions,
    official_application_url: input.officialApplicationUrl,
    vacancy_count: input.vacancyCount,
    needs_reverification: input.needsReverification,
    verification_interval_days: input.verificationIntervalDays,
    next_verification_due_at:
      input.status === "published" || input.status === "closing_soon"
        ? computeNextVerificationDueAt(nowIso, input.verificationIntervalDays)
        : null,
    source_updated_at: input.sourceUpdatedAt
      ? new Date(input.sourceUpdatedAt).toISOString()
      : null,
    requires_correction: input.requiresCorrection,
    destination_inaccessible: input.destinationInaccessible,
    verification_notes: input.verificationNotes,
    last_verified_at: nowIso,
    last_verified_by_admin_id: session.adminId,
  };

  let opportunityId = input.id ?? null;

  if (opportunityId) {
    const { error } = await supabase
      .from("opportunities")
      .update(payload)
      .eq("id", opportunityId);
    if (error) {
      return { ok: false, error: formatAdminDbError(error, "Failed to update opportunity.") };
    }
  } else {
    const insertId = canonicalId ?? crypto.randomUUID();
    const { data, error } = await supabase
      .from("opportunities")
      .insert({ ...payload, id: insertId, first_discovered_at: nowIso })
      .select("id, slug")
      .single();
    if (error || !data) {
      return {
        ok: false,
        error: formatAdminDbError(error, "Failed to create opportunity."),
      };
    }
    opportunityId = data.id as string;
    finalSlug = (data.slug as string | undefined) ?? finalSlug;
  }

  // Sync locations
  const { error: locDelErr } = await supabase
    .from("opportunity_locations")
    .delete()
    .eq("opportunity_id", opportunityId);
  if (locDelErr) {
    return {
      ok: false,
      error: formatAdminDbError(locDelErr, "Opportunity saved, but clearing old locations failed."),
    };
  }
  if (input.locationIds.length > 0) {
    const { error: locErr } = await supabase
      .from("opportunity_locations")
      .insert(
        input.locationIds.map((locationId) => ({
          opportunity_id: opportunityId,
          location_id: locationId,
        }))
      );
    if (locErr) {
      return {
        ok: false,
        error: formatAdminDbError(locErr, "Opportunity saved, but updating locations failed."),
      };
    }
  }

  // Sync skills (required + preferred)
  const { error: skillDelErr } = await supabase
    .from("opportunity_skills")
    .delete()
    .eq("opportunity_id", opportunityId);
  if (skillDelErr) {
    return {
      ok: false,
      error: formatAdminDbError(skillDelErr, "Opportunity saved, but clearing old skills failed."),
    };
  }

  const skillRows = [
    ...input.requiredSkillIds.map((skillId) => ({
      opportunity_id: opportunityId,
      skill_id: skillId,
      requirement_level: "required" as const,
    })),
    ...input.preferredSkillIds
      .filter((id) => !input.requiredSkillIds.includes(id))
      .map((skillId) => ({
        opportunity_id: opportunityId,
        skill_id: skillId,
        requirement_level: "preferred" as const,
      })),
  ];

  if (skillRows.length > 0) {
    const { error: skillInsErr } = await supabase
      .from("opportunity_skills")
      .insert(skillRows);
    if (skillInsErr) {
      return {
        ok: false,
        error: formatAdminDbError(skillInsErr, "Failed to save opportunity skills."),
      };
    }
  }

  // Attach optional initial source reference on create
  if (
    !input.id &&
    input.initialSourceId &&
    input.initialSourceUrl
  ) {
    const appUrl = input.officialApplicationUrl ?? input.initialSourceUrl;
    const { error: srcRefErr } = await supabase.from("source_references").insert({
      opportunity_id: opportunityId,
      source_id: input.initialSourceId,
      external_job_id: input.initialExternalJobId,
      source_url: input.initialSourceUrl,
      application_url: appUrl,
      is_primary: true,
      source_posted_at: input.originalPostedAt
        ? new Date(input.originalPostedAt).toISOString()
        : null,
      discovered_at: nowIso,
      last_verified_at: nowIso,
    });
    if (srcRefErr) {
      return {
        ok: false,
        error: formatAdminDbError(srcRefErr, "Opportunity saved, but failed to attach initial source reference."),
      };
    }
  }

  // Append audit status history on create or status change
  if (!input.id || previousStatus !== input.status) {
    await supabase.from("opportunity_status_history").insert({
      opportunity_id: opportunityId,
      from_status: previousStatus,
      to_status: input.status,
      reason:
        input.statusChangeReason ??
        (!input.id ? "Initial listing created in Admin CMS." : "Status updated via Admin CMS."),
      changed_by_admin_id: session.adminId,
      changed_at: nowIso,
    });
  }

  revalidatePublicCatalog([
    `/opportunities/${finalSlug}`,
    `/jobs/${finalSlug}`,
    `/admin/jobs/${opportunityId}/edit`,
  ]);

  return { ok: true, data: { id: opportunityId, slug: finalSlug } };
}

export async function transitionOpportunityStatusAction(
  opportunityId: string,
  targetStatus: OpportunityStatus,
  reason?: string
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const { supabase, session } = guard.ctx;
  const { data: existing, error: readErr } = await supabase
    .from("opportunities")
    .select("status, slug, verification_interval_days")
    .eq("id", opportunityId)
    .maybeSingle();

  if (readErr || !existing) {
    return { ok: false, error: "Opportunity not found." };
  }

  if (isExplicitClosureStatus(targetStatus) && !reason?.trim()) {
    return {
      ok: false,
      error:
        "Provide an explicit confirmation reason before marking an opportunity as closed or expired.",
    };
  }

  const nowIso = new Date().toISOString();
  const intervalDays =
    (existing.verification_interval_days as number | null) ?? 7;
  const { error: updErr } = await supabase
    .from("opportunities")
    .update({
      status: targetStatus,
      last_verified_at: nowIso,
      last_verified_by_admin_id: session.adminId,
      next_verification_due_at:
        targetStatus === "published" || targetStatus === "closing_soon"
          ? computeNextVerificationDueAt(nowIso, intervalDays)
          : null,
      needs_reverification: targetStatus === "closed" ? false : undefined,
    })
    .eq("id", opportunityId);

  if (updErr) {
    return {
      ok: false,
      error: formatAdminDbError(updErr, "Failed to update listing status."),
    };
  }

  await supabase.from("opportunity_status_history").insert({
    opportunity_id: opportunityId,
    from_status: existing.status as OpportunityStatus,
    to_status: targetStatus,
    reason: reason?.trim() || `Transitioned to ${targetStatus}.`,
    changed_by_admin_id: session.adminId,
    changed_at: nowIso,
  });

  revalidatePublicCatalog([
    `/opportunities/${existing.slug as string}`,
    `/jobs/${existing.slug as string}`,
    `/admin/jobs/${opportunityId}/edit`,
  ]);
  return { ok: true };
}

export async function setOpportunityReverificationAction(
  opportunityId: string,
  needsReverification: boolean,
  notes?: string
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess();
  if (!guard.ok) return { ok: false, error: guard.error };

  const { supabase, session } = guard.ctx;
  const nowIso = new Date().toISOString();

  const { data: current } = await supabase
    .from("opportunities")
    .select("status, verification_interval_days, verification_notes")
    .eq("id", opportunityId)
    .maybeSingle();
  const intervalDays =
    (current?.verification_interval_days as number | null) ?? 7;
  const isActiveStatus =
    current?.status === "published" || current?.status === "closing_soon";

  const { data: existing, error } = await supabase
    .from("opportunities")
    .update({
      needs_reverification: needsReverification,
      requires_correction: needsReverification ? undefined : false,
      destination_inaccessible: needsReverification ? undefined : false,
      ...(notes !== undefined ? { verification_notes: notes.trim() || null } : {}),
      last_verified_at: nowIso,
      next_verification_due_at: !isActiveStatus
        ? null
        : needsReverification
          ? nowIso
          : computeNextVerificationDueAt(nowIso, intervalDays),
      last_verified_by_admin_id: session.adminId,
    })
    .eq("id", opportunityId)
    .select("slug")
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Failed to update verification flag."),
    };
  }

  revalidatePublicCatalog([
    ...(existing?.slug
      ? [`/opportunities/${existing.slug as string}`, `/jobs/${existing.slug as string}`]
      : []),
    `/admin/jobs/${opportunityId}/edit`,
  ]);
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Protected Workplace Coordinates (Nearby Opportunity Discovery)             */
/* -------------------------------------------------------------------------- */

export async function resolveAdminWorkplaceQueryAction(query: string): Promise<
  ActionResult<{
    label: string;
    lat: number;
    lon: number;
    precisionLevel: LocationPrecisionLevel;
    source: "india_city_reference" | "nominatim_osm";
    attribution: string | null;
  }>
> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const res = await resolveManualLocationQuery(query);
  if (!res.ok) {
    return { ok: false, error: res.message };
  }
  return {
    ok: true,
    data: {
      label: res.label,
      lat: res.lat,
      lon: res.lon,
      precisionLevel: res.precisionLevel,
      source: res.source,
      attribution: res.attribution,
    },
  };
}

export async function saveAdminOpportunityLocationAction(input: {
  opportunityId: string;
  latitude: number;
  longitude: number;
  precisionLevel: LocationPrecisionLevel;
  displayLabel: string;
  geocodingSource: string;
}): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  if (
    !Number.isFinite(input.latitude) ||
    !Number.isFinite(input.longitude) ||
    input.latitude < -90 ||
    input.latitude > 90 ||
    input.longitude < -180 ||
    input.longitude > 180
  ) {
    return { ok: false, error: "Enter valid latitude (-90..90) and longitude (-180..180)." };
  }

  const label = input.displayLabel.trim();
  if (label.length < 2) {
    return { ok: false, error: "Provide a short display label for the workplace location." };
  }

  const { error } = await guard.ctx.supabase.rpc("admin_upsert_opportunity_location", {
    p_opportunity_id: input.opportunityId,
    p_latitude: input.latitude,
    p_longitude: input.longitude,
    p_precision_level: input.precisionLevel,
    p_display_label: label,
    p_geocoding_source: input.geocodingSource.trim() || "manual_admin",
  });

  if (error) {
    const isMissingRpc = error.code === "PGRST202" || error.code === "42883";
    return {
      ok: false,
      error: isMissingRpc
        ? "Workplace coordinate storage is not enabled in the database yet."
        : formatAdminDbError(error, "Could not save workplace coordinates."),
    };
  }

  revalidatePublicCatalog([`/admin/jobs/${input.opportunityId}/edit`]);
  return { ok: true };
}

export async function clearAdminOpportunityLocationAction(
  opportunityId: string
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const { error } = await guard.ctx.supabase.rpc("admin_clear_opportunity_location", {
    p_opportunity_id: opportunityId,
  });

  if (error) {
    const isMissingRpc = error.code === "PGRST202" || error.code === "42883";
    return {
      ok: false,
      error: isMissingRpc
        ? "Workplace coordinate storage is not enabled in the database yet."
        : formatAdminDbError(error, "Could not clear workplace coordinates."),
    };
  }

  revalidatePublicCatalog([`/admin/jobs/${opportunityId}/edit`]);
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Multi-Source References                                                    */
/* -------------------------------------------------------------------------- */

export async function addSourceReferenceAction(
  rawInput: unknown
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const parsed = sourceReferenceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the source reference fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const input = parsed.data;
  const { supabase } = guard.ctx;
  const nowIso = new Date().toISOString();

  if (input.isPrimary) {
    const { error: resetErr } = await supabase
      .from("source_references")
      .update({ is_primary: false })
      .eq("opportunity_id", input.opportunityId);
    if (resetErr) {
      return {
        ok: false,
        error: formatAdminDbError(resetErr, "Failed to clear previous primary source."),
      };
    }
  }

  const { error } = await supabase.from("source_references").insert({
    opportunity_id: input.opportunityId,
    source_id: input.sourceId,
    external_job_id: input.externalJobId,
    source_url: input.sourceUrl,
    application_url: input.applicationUrl,
    is_primary: input.isPrimary,
    source_posted_at: input.sourcePostedAt
      ? new Date(input.sourcePostedAt).toISOString()
      : null,
    notes: input.notes,
    discovered_at: nowIso,
    last_verified_at: nowIso,
  });

  if (error) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Failed to add source reference."),
    };
  }

  revalidatePublicCatalog([`/admin/jobs/${input.opportunityId}/edit`]);
  return { ok: true };
}

export async function setPrimarySourceReferenceAction(
  opportunityId: string,
  referenceId: string
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const { supabase } = guard.ctx;
  const { error: resetErr } = await supabase
    .from("source_references")
    .update({ is_primary: false })
    .eq("opportunity_id", opportunityId);
  if (resetErr) {
    return {
      ok: false,
      error: formatAdminDbError(resetErr, "Failed to clear previous primary source."),
    };
  }

  const { error } = await supabase
    .from("source_references")
    .update({ is_primary: true })
    .eq("id", referenceId)
    .eq("opportunity_id", opportunityId);

  if (error) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Failed to update primary source."),
    };
  }

  revalidatePublicCatalog([`/admin/jobs/${opportunityId}/edit`]);
  return { ok: true };
}

export async function removeSourceReferenceAction(
  opportunityId: string,
  referenceId: string
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const { error } = await guard.ctx.supabase
    .from("source_references")
    .delete()
    .eq("id", referenceId)
    .eq("opportunity_id", opportunityId);

  if (error) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Failed to delete source reference."),
    };
  }

  revalidatePublicCatalog([`/admin/jobs/${opportunityId}/edit`]);
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Job Sources Management                                                     */
/* -------------------------------------------------------------------------- */

export async function upsertJobSourceAction(
  rawInput: unknown
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const parsed = jobSourceFormSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the job source fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const input = parsed.data;
  const { supabase, session } = guard.ctx;
  const nowIso = new Date().toISOString();
  let adminNotes = input.adminNotes ?? null;
  if (input.id && !adminNotes) {
    const { data: previousReviews, error: previousReviewsError } = await supabase
      .from("source_permission_reviews")
      .select("admin_notes")
      .eq("source_id", input.id)
      .not("admin_notes", "is", null)
      .neq("admin_notes", "")
      .order("reviewed_at", { ascending: false })
      .limit(1);

    if (previousReviewsError) {
      return {
        ok: false,
        error: formatAdminDbError(
          previousReviewsError,
          "Failed to preserve the existing private source notes."
        ),
      };
    }

    adminNotes = previousReviews?.[0]?.admin_notes?.trim() || null;
  }

  const payload = {
    name: input.name,
    slug: input.slug,
    access_method: input.accessMethod,
    source_category: input.sourceCategory as SourceCategory,
    redistribution_status: input.redistributionStatus as SourceRedistributionStatus,
    last_permissions_review_at: nowIso,
    website_url: input.websiteUrl,
    attribution_label: input.attributionLabel,
    terms_reference_url: input.termsReferenceUrl,
    is_active: input.isActive,
  };

  let sourceId = input.id ?? null;
  if (sourceId) {
    const { error } = await supabase
      .from("job_sources")
      .update(payload)
      .eq("id", sourceId);
    if (error) {
      return {
        ok: false,
        error: formatAdminDbError(error, "Failed to update source."),
      };
    }
  } else {
    const { data, error } = await supabase
      .from("job_sources")
      .insert(payload)
      .select("id")
      .single();
    if (error || !data) {
      return {
        ok: false,
        error: formatAdminDbError(error, "Failed to create source."),
      };
    }
    sourceId = data.id as string;
  }

  // Append private governance review record (holds internal notes privately).
  await supabase.from("source_permission_reviews").insert({
    source_id: sourceId,
    source_category: input.sourceCategory as SourceCategory,
    redistribution_status: input.redistributionStatus as SourceRedistributionStatus,
    terms_url_checked: input.termsReferenceUrl,
    admin_notes: adminNotes,
    reviewed_by_admin_id: session.adminId,
    reviewed_at: nowIso,
  });

  revalidatePublicCatalog();
  return { ok: true };
}

export async function toggleJobSourceActiveAction(
  sourceId: string,
  nextActive: boolean
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const { error } = await guard.ctx.supabase
    .from("job_sources")
    .update({ is_active: nextActive })
    .eq("id", sourceId);

  if (error) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Failed to update source status."),
    };
  }

  revalidatePublicCatalog();
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Milestone 4: Verification & Freshness Management                           */
/* -------------------------------------------------------------------------- */

export async function updateOpportunityVerificationAction(
  rawInput: unknown
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess();
  if (!guard.ok) return { ok: false, error: guard.error };

  const parsed = verificationUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix verification fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const input = parsed.data;
  const { supabase, session } = guard.ctx;
  const nowIso = new Date().toISOString();

  const { data: existing, error: readErr } = await supabase
    .from("opportunities")
    .select("slug, verification_interval_days, status")
    .eq("id", input.opportunityId)
    .maybeSingle();

  if (readErr || !existing) {
    return { ok: false, error: "Opportunity not found." };
  }

  const intervalDays =
    input.verificationIntervalDays ??
    (existing.verification_interval_days as number | null) ??
    7;

  const isActive =
    existing.status === "published" || existing.status === "closing_soon";

  const updatePayload: Record<string, unknown> = {
    needs_reverification: input.needsReverification,
    verification_interval_days: intervalDays,
    verification_notes: input.notes,
    last_verified_at: nowIso,
    last_verified_by_admin_id: session.adminId,
    next_verification_due_at:
      isActive && !input.needsReverification
        ? computeNextVerificationDueAt(nowIso, intervalDays)
        : isActive
          ? nowIso
          : null,
  };

  if (input.requiresCorrection !== undefined) {
    updatePayload.requires_correction = input.requiresCorrection;
  }
  if (input.destinationInaccessible !== undefined) {
    updatePayload.destination_inaccessible = input.destinationInaccessible;
    updatePayload.destination_checked_at = nowIso;
  }
  if (input.sourceUpdatedAt !== undefined) {
    updatePayload.source_updated_at = input.sourceUpdatedAt
      ? new Date(input.sourceUpdatedAt).toISOString()
      : null;
  }

  const { error } = await supabase
    .from("opportunities")
    .update(updatePayload)
    .eq("id", input.opportunityId);

  if (error) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Failed to update verification details."),
    };
  }

  revalidatePublicCatalog([
    `/opportunities/${existing.slug as string}`,
    `/admin/jobs/${input.opportunityId}/edit`,
  ]);
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Milestone 4: Job Intake Workspace & AI Extraction                          */
/* -------------------------------------------------------------------------- */

export async function createQuickLocationAction(input: {
  city: string;
  state: string;
  region: string;
  isRemoteProxy?: boolean;
}): Promise<ActionResult<{ id: string; city: string; slug: string }>> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const city = input.city.trim();
  const state = input.state.trim();
  const region = input.region.trim();
  const slug = slugify(city);
  if (city.length < 2 || state.length < 2 || region.length < 2 || !slug) {
    return { ok: false, error: "Enter a valid city, state, and region." };
  }

  const { data, error } = await guard.ctx.supabase
    .from("locations")
    .insert({
      slug,
      city,
      state,
      country: "IN",
      region,
      is_remote_proxy: input.isRemoteProxy ?? false,
    })
    .select("id, city, slug")
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Failed to create location."),
    };
  }

  revalidatePublicCatalog();
  return {
    ok: true,
    data: {
      id: data.id as string,
      city: data.city as string,
      slug: data.slug as string,
    },
  };
}

export async function createQuickCompanyAction(input: {
  name: string;
  industry: string;
  headquartersCity: string;
  headquartersState: string;
}): Promise<ActionResult<{ id: string; name: string; slug: string }>> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const baseSlug = slugify(input.name);
  const parsed = companyFormSchema.safeParse({
    name: input.name,
    slug: baseSlug.length >= 2 ? baseSlug : `company-${Date.now()}`,
    sector: "private",
    industry: input.industry || "General",
    description: "",
    headquartersCity: input.headquartersCity || "Bengaluru",
    headquartersState: input.headquartersState || "Karnataka",
    isVerified: false,
    locationIds: [],
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "Enter a valid company name, industry, HQ city, and state.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { data, error } = await guard.ctx.supabase
    .from("companies")
    .insert({
      name: parsed.data.name,
      slug: parsed.data.slug,
      sector: parsed.data.sector,
      industry: parsed.data.industry,
      description: parsed.data.description,
      headquarters_city: parsed.data.headquartersCity,
      headquarters_state: parsed.data.headquartersState,
      is_verified: false,
    })
    .select("id, name, slug")
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Failed to create company."),
    };
  }

  revalidatePublicCatalog();
  return {
    ok: true,
    data: {
      id: data.id as string,
      name: data.name as string,
      slug: data.slug as string,
    },
  };
}

const INTAKE_FIELD_LABELS: Record<string, string> = {
  title: "Job title",
  companyId: "Company",
  proposedCompanyName: "Employer name",
  sourceId: "Discovery source",
  sourceUrl: "Original source URL",
  officialApplicationUrl: "Official employer apply URL",
  externalJobId: "Requisition / External ID",
  employmentType: "Employment type",
  workMode: "Work mode",
  locationText: "Location notes",
  locationIds: "Locations",
  rawDescription: "Job description",
  adminNotes: "Private administrator notes",
};

function formatIntakeFieldErrorSummary(
  fieldErrors: Record<string, string[] | undefined>,
  fallback: string
): string {
  const parts = Object.entries(fieldErrors)
    .map(([key, msgs]) => {
      const msg = msgs?.[0];
      if (!msg) return null;
      const label = INTAKE_FIELD_LABELS[key] ?? key;
      return `${label}: ${msg}`;
    })
    .filter((v): v is string => Boolean(v));
  if (parts.length === 0) return fallback;
  return `Please fix ${parts.length === 1 ? "this field" : "these fields"} — ${parts.join(" · ")}`;
}

export async function saveIntakeRecordAction(
  rawInput: unknown
): Promise<ActionResult<{ id: string; duplicateMatches: DuplicateMatchCandidate[] }>> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const parsed = intakeRecordFormSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    return {
      ok: false,
      error: formatIntakeFieldErrorSummary(fieldErrors, "Please fix the intake fields."),
      fieldErrors,
    };
  }

  const input = parsed.data;
  const { supabase, session } = guard.ctx;

  // Always check duplicates when enough identity data is present.
  let duplicateMatches: DuplicateMatchCandidate[] = [];
  if (input.title || input.sourceUrl || input.officialApplicationUrl || input.externalJobId) {
    const records = await listDuplicateProbeRecords(supabase);
    duplicateMatches = findPotentialDuplicates(
      {
        companyId: input.companyId,
        companyName: input.proposedCompanyName,
        title: input.title ?? "",
        locationIds: input.locationIds,
        employmentType: input.employmentType,
        descriptionText: input.rawDescription || null,
        externalJobId: input.externalJobId,
        sourceUrl: input.sourceUrl,
        applicationUrl: input.officialApplicationUrl,
      },
      records
    );
  }

  const intakeStatus: IntakeStatus =
    duplicateMatches.length > 0 ? "duplicate_flagged" : "draft_intake";

  const payload = {
    title: input.title,
    company_id: input.companyId,
    proposed_company_name: input.proposedCompanyName,
    source_id: input.sourceId,
    source_url: input.sourceUrl,
    official_application_url: input.officialApplicationUrl,
    external_job_id: input.externalJobId,
    employment_type: input.employmentType,
    work_mode: input.workMode,
    location_text: input.locationText,
    location_ids: input.locationIds,
    raw_description: input.rawDescription,
    admin_notes: input.adminNotes,
    intake_status: intakeStatus,
    duplicate_matches: duplicateMatches,
  };

  if (input.id) {
    const { data: existingIntake } = await supabase
      .from("job_intake_records")
      .select("intake_status")
      .eq("id", input.id)
      .maybeSingle();
    if (
      existingIntake &&
      (existingIntake.intake_status === "converted" ||
        existingIntake.intake_status === "attached_source")
    ) {
      return {
        ok: false,
        error:
          "This intake record has already been converted or attached and can no longer be overwritten.",
      };
    }
    const { error } = await supabase
      .from("job_intake_records")
      .update(payload)
      .eq("id", input.id)
      .not("intake_status", "in", "(converted,attached_source)");
    if (error) {
      return {
        ok: false,
        error: formatAdminDbError(error, "Failed to update intake record."),
      };
    }
    revalidatePublicCatalog();
    return { ok: true, data: { id: input.id, duplicateMatches } };
  }

  const { data, error } = await supabase
    .from("job_intake_records")
    .insert({ ...payload, created_by_admin_id: session.adminId })
    .select("id")
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Failed to save intake record."),
    };
  }

  revalidatePublicCatalog();
  return { ok: true, data: { id: data.id as string, duplicateMatches } };
}

export async function runIntakeExtractionAction(
  rawInput: unknown
): Promise<
  ActionResult<{
    intakeId: string;
    extraction: ExtractionExecutionResult;
    duplicateMatches: DuplicateMatchCandidate[];
    intakeDuplicateWarnings: string[];
  }>
> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const parsed = intakeRecordFormSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    return {
      ok: false,
      error: formatIntakeFieldErrorSummary(
        fieldErrors,
        "Please fix the intake fields before extracting."
      ),
      fieldErrors,
    };
  }

  const input = parsed.data;
  if (!input.rawDescription || input.rawDescription.trim().length < 20) {
    return {
      ok: false,
      error: "Paste at least 20 characters of job description text before running extraction.",
    };
  }

  const { supabase, session } = guard.ctx;
  const aiConfig = getAiExtractionConfig();

  const extraction = await runJobDescriptionExtraction(input.rawDescription, {
    provider: aiConfig.provider,
    apiKey: aiConfig.apiKey,
    model: aiConfig.model,
    baseUrl: aiConfig.baseUrl,
    knownTitle: input.title,
    knownCompany: input.proposedCompanyName,
  });

  // Duplicate check using both header values and extracted signals.
  const records = await listDuplicateProbeRecords(supabase);
  const probeInput = {
    companyId: input.companyId,
    companyName: input.proposedCompanyName ?? extraction.data.company.name,
    title: input.title ?? extraction.data.position.title ?? "",
    locationIds: input.locationIds,
    employmentType: input.employmentType ?? extraction.data.position.employmentType,
    descriptionText: input.rawDescription,
    externalJobId: input.externalJobId ?? extraction.data.application.externalJobId,
    sourceUrl: input.sourceUrl,
    applicationUrl: input.officialApplicationUrl,
  };
  const duplicateMatches = findPotentialDuplicates(probeInput, records);

  // Cross-intake duplicate check: warn if another active intake record looks identical
  // (separate from canonical opportunities so attach_source only targets opportunities).
  const { data: siblingIntakes } = await supabase
    .from("job_intake_records")
    .select(
      "id, title, company_id, proposed_company_name, external_job_id, source_url, official_application_url, intake_status, employment_type, companies ( name )"
    )
    .in("intake_status", ["draft_intake", "extracted", "awaiting_review", "duplicate_flagged"])
    .limit(300);

  const intakeProbeCandidates = ((siblingIntakes ?? []) as unknown as Array<{
    id: string;
    title: string | null;
    company_id: string | null;
    proposed_company_name: string | null;
    external_job_id: string | null;
    source_url: string | null;
    official_application_url: string | null;
    employment_type: EmploymentType | null;
    companies: { name: string } | null;
  }>)
    .filter((row) => row.id !== input.id)
    .map((row) => ({
      id: row.id,
      companyId: row.company_id ?? "",
      companyName: row.companies?.name ?? row.proposed_company_name ?? "",
      title: row.title ?? "",
      status: "draft" as OpportunityStatus,
      employmentType: row.employment_type ?? undefined,
      locationIds: [] as string[],
      externalJobIds: row.external_job_id ? [row.external_job_id] : [],
      urls: [
        ...(row.source_url ? [row.source_url] : []),
        ...(row.official_application_url ? [row.official_application_url] : []),
      ],
    }));

  const crossIntakeMatches = findPotentialDuplicates(probeInput, intakeProbeCandidates);
  const intakeDuplicateWarnings = crossIntakeMatches.map(
    (m) =>
      `Possible duplicate intake record: "${m.title}" (${m.companyName || "Unknown company"}) — ${m.reasons[0] ?? "similar signals"}`
  );

  const nextStatus: IntakeStatus =
    duplicateMatches.length > 0 || crossIntakeMatches.length > 0
      ? "duplicate_flagged"
      : "awaiting_review";

  const intakePayload = {
    title: input.title ?? extraction.data.position.title,
    company_id: input.companyId,
    proposed_company_name:
      input.proposedCompanyName ?? extraction.data.company.name,
    source_id: input.sourceId,
    source_url: input.sourceUrl,
    official_application_url: input.officialApplicationUrl,
    external_job_id:
      input.externalJobId ?? extraction.data.application.externalJobId,
    employment_type:
      input.employmentType ?? extraction.data.position.employmentType,
    work_mode: input.workMode ?? extraction.data.location.workArrangement,
    location_text:
      input.locationText ??
      (extraction.data.location.cities.length > 0
        ? extraction.data.location.cities.join(", ")
        : null),
    location_ids: input.locationIds,
    raw_description: input.rawDescription,
    admin_notes: input.adminNotes,
    intake_status: nextStatus,
    extracted_payload: extraction.data,
    evidence_map: extraction.data.evidence,
    confirmation_fields: extraction.data.fieldsNeedingConfirmation,
    duplicate_matches: duplicateMatches,
  };

  let intakeId = input.id ?? null;
  if (intakeId) {
    const { data: existingIntake } = await supabase
      .from("job_intake_records")
      .select("intake_status")
      .eq("id", intakeId)
      .maybeSingle();
    if (
      existingIntake &&
      (existingIntake.intake_status === "converted" ||
        existingIntake.intake_status === "attached_source")
    ) {
      return {
        ok: false,
        error:
          "This intake record has already been converted or attached and cannot be re-extracted.",
      };
    }
    const { error } = await supabase
      .from("job_intake_records")
      .update(intakePayload)
      .eq("id", intakeId)
      .not("intake_status", "in", "(converted,attached_source)");
    if (error) {
      return {
        ok: false,
        error: formatAdminDbError(error, "Failed to save extracted intake."),
      };
    }
  } else {
    const { data, error } = await supabase
      .from("job_intake_records")
      .insert({ ...intakePayload, created_by_admin_id: session.adminId })
      .select("id")
      .single();
    if (error || !data) {
      return {
        ok: false,
        error: formatAdminDbError(error, "Failed to save extracted intake."),
      };
    }
    intakeId = data.id as string;
  }

  // Record append-only extraction audit run.
  await supabase.from("extraction_runs").insert({
    intake_record_id: intakeId,
    provider: extraction.provider,
    model: extraction.model,
    mode: extraction.mode,
    status: "succeeded",
    input_char_count: input.rawDescription.length,
    output_payload: extraction.data,
    evidence_map: extraction.data.evidence,
    confirmation_fields: extraction.data.fieldsNeedingConfirmation,
    error_message:
      extraction.warnings.length > 0 ? extraction.warnings.join(" | ").slice(0, 500) : null,
    duration_ms: extraction.durationMs,
    created_by_admin_id: session.adminId,
  });

  revalidatePublicCatalog();
  return {
    ok: true,
    data: { intakeId, extraction, duplicateMatches, intakeDuplicateWarnings },
  };
}

export async function resolveIntakeDuplicateAction(
  rawInput: unknown
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const parsed = duplicateDecisionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Invalid duplicate decision payload." };
  }

  const input = parsed.data;
  const { supabase, session } = guard.ctx;
  const nowIso = new Date().toISOString();

  const { data: intake, error: readErr } = await supabase
    .from("job_intake_records")
    .select(
      "id, intake_status, source_id, source_url, official_application_url, external_job_id, admin_notes"
    )
    .eq("id", input.intakeRecordId)
    .maybeSingle();

  if (readErr || !intake) {
    return { ok: false, error: "Intake record not found." };
  }
  if (
    intake.intake_status === "converted" ||
    intake.intake_status === "attached_source"
  ) {
    return {
      ok: false,
      error: "This intake record has already been converted or attached.",
    };
  }

  let sourceReferenceId: string | null = null;
  let nextStatus: IntakeStatus = "awaiting_review";

  if (input.decision === "attach_source") {
    if (!input.targetOpportunityId) {
      return { ok: false, error: "Select the existing opportunity to attach this source to." };
    }
    if (!intake.source_id || !intake.source_url) {
      return {
        ok: false,
        error: "Intake record needs a discovery source and original source URL before attaching.",
      };
    }

    const appUrl =
      (intake.official_application_url as string | null) ??
      (intake.source_url as string);

    const { data: refRow, error: refErr } = await supabase
      .from("source_references")
      .insert({
        opportunity_id: input.targetOpportunityId,
        source_id: intake.source_id,
        external_job_id: intake.external_job_id,
        source_url: intake.source_url,
        application_url: appUrl,
        is_primary: false,
        notes: input.reason ?? "Attached from duplicate review in Intake Workspace.",
        discovered_at: nowIso,
        last_verified_at: nowIso,
      })
      .select("id")
      .single();

    if (refErr) {
      return {
        ok: false,
        error: formatAdminDbError(refErr, "Could not attach source reference."),
      };
    }

    sourceReferenceId = refRow.id as string;
    nextStatus = "attached_source";

    await supabase
      .from("job_intake_records")
      .update({
        intake_status: nextStatus,
        linked_opportunity_id: input.targetOpportunityId,
      })
      .eq("id", intake.id);
  } else if (input.decision === "mark_unrelated") {
    nextStatus = "unrelated_confirmed";
    await supabase
      .from("job_intake_records")
      .update({ intake_status: nextStatus })
      .eq("id", intake.id);
  } else {
    // keep_separate
    nextStatus = "awaiting_review";
    await supabase
      .from("job_intake_records")
      .update({ intake_status: nextStatus })
      .eq("id", intake.id);
  }

  // Always log auditable duplicate resolution event.
  await supabase.from("duplicate_audit_events").insert({
    intake_record_id: intake.id,
    target_opportunity_id: input.targetOpportunityId ?? null,
    source_reference_id: sourceReferenceId,
    decision: input.decision,
    reason: input.reason,
    decided_by_admin_id: session.adminId,
    decided_at: nowIso,
  });

  revalidatePublicCatalog(
    input.targetOpportunityId
      ? [`/admin/jobs/${input.targetOpportunityId}/edit`]
      : []
  );
  return { ok: true };
}

async function ensureSkillsExist(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseAuthServerClient>>>,
  rawNames: readonly string[]
): Promise<string[]> {
  const cleaned = Array.from(
    new Map(
      rawNames
        .map((n) => n.replace(/\.+$/, "").trim())
        .filter((n) => n.length >= 2 && n.length <= 80)
        .map((n) => [slugify(n), n])
    ).entries()
  ).filter(([slug]) => slug.length >= 2);

  if (cleaned.length === 0) return [];
  const slugs = cleaned.map(([slug]) => slug);

  const { data: existingRows } = await supabase
    .from("skills")
    .select("id, slug")
    .in("slug", slugs);

  const bySlug = new Map<string, string>(
    (existingRows ?? []).map((r) => [r.slug as string, r.id as string])
  );

  const missing = cleaned
    .filter(([slug]) => !bySlug.has(slug))
    .map(([slug, name]) => ({ slug, name, domain: "General" }));

  if (missing.length > 0) {
    const { data: inserted } = await supabase
      .from("skills")
      .upsert(missing, { onConflict: "slug" })
      .select("id, slug");
    for (const row of inserted ?? []) {
      bySlug.set(row.slug as string, row.id as string);
    }
  }

  return slugs
    .map((slug) => bySlug.get(slug))
    .filter((id): id is string => Boolean(id));
}

export async function createQuickSkillAction(
  name: string,
  domain = "General"
): Promise<ActionResult<{ id: string; name: string; slug: string; domain: string }>> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const cleanName = name.replace(/\.+$/, "").trim();
  const slug = slugify(cleanName);
  if (cleanName.length < 2 || cleanName.length > 80 || slug.length < 2) {
    return { ok: false, error: "Enter a skill name between 2 and 80 characters." };
  }

  const { supabase } = guard.ctx;
  const { data: existing } = await supabase
    .from("skills")
    .select("id, name, slug, domain")
    .eq("slug", slug)
    .maybeSingle();

  if (existing) {
    return {
      ok: true,
      data: {
        id: existing.id as string,
        name: existing.name as string,
        slug: existing.slug as string,
        domain: existing.domain as string,
      },
    };
  }

  const { data, error } = await supabase
    .from("skills")
    .insert({
      slug,
      name: cleanName,
      domain: domain.trim().slice(0, 60) || "General",
    })
    .select("id, name, slug, domain")
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Could not add skill."),
    };
  }

  revalidatePublicCatalog();
  return {
    ok: true,
    data: {
      id: data.id as string,
      name: data.name as string,
      slug: data.slug as string,
      domain: data.domain as string,
    },
  };
}

export async function convertIntakeToDraftOpportunityAction(input: {
  intakeId: string;
  companyId: string;
  title: string;
  summary: string;
  locationIds: string[];
  employmentType: EmploymentType;
  workMode: WorkMode;
  targetStatus?: "draft" | "published";
}): Promise<ActionResult<{ opportunityId: string; slug: string }>> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const convertSchema = z.object({
    intakeId: z.string().uuid(),
    companyId: z.string().uuid("Select a company"),
    title: z.string().trim().min(3, "Job title is required").max(200),
    summary: z.string().trim().min(10, "Provide a concise summary (min 10 chars)").max(600),
    locationIds: z.array(z.string().uuid()).min(1, "Select at least one location before creating the opportunity."),
    employmentType: z.enum(EMPLOYMENT_TYPES),
    workMode: z.enum(WORK_MODES),
    targetStatus: z.enum(["draft", "published"]).default("draft"),
  });
  const parsedInput = convertSchema.safeParse(input);
  if (!parsedInput.success) {
    const fieldErrors = parsedInput.error.flatten().fieldErrors;
    const firstError = Object.values(fieldErrors)
      .flat()
      .find((m): m is string => typeof m === "string");
    return {
      ok: false,
      error: firstError ?? "Invalid conversion parameters.",
      fieldErrors,
    };
  }
  const safeInput = parsedInput.data;

  const { supabase, session } = guard.ctx;
  const { data: intake, error: readErr } = await supabase
    .from("job_intake_records")
    .select(
      `id, intake_status, linked_opportunity_id, source_id, source_url,
       official_application_url, external_job_id, raw_description, extracted_payload,
       job_sources ( source_category, redistribution_status )`
    )
    .eq("id", safeInput.intakeId)
    .maybeSingle();

  if (readErr || !intake) {
    return { ok: false, error: "Intake record not found." };
  }

  // Prevent accidental duplicate conversions from double-clicks or re-submits.
  if (intake.intake_status === "converted" || intake.linked_opportunity_id) {
    return {
      ok: false,
      error: "This intake record was already converted or linked to an opportunity.",
    };
  }

  const srcJoin = intake.job_sources as unknown as {
    source_category: SourceCategory;
    redistribution_status: SourceRedistributionStatus;
  } | null;

  const targetStatus = safeInput.targetStatus;
  if (targetStatus !== "draft") {
    const policy = evaluateIntakeSourcePolicy(
      srcJoin?.source_category,
      srcJoin?.redistribution_status
    );
    if (policy.level === "block") {
      return { ok: false, error: policy.message };
    }
  }

  // Atomically claim intake before creating the opportunity so concurrent clicks
  // cannot convert the same intake twice.
  const previousIntakeStatus = intake.intake_status as IntakeStatus;
  const { data: claimed, error: claimErr } = await supabase
    .from("job_intake_records")
    .update({ intake_status: "converted" })
    .eq("id", safeInput.intakeId)
    .not("intake_status", "in", "(converted,attached_source)")
    .is("linked_opportunity_id", null)
    .select("id")
    .maybeSingle();
  if (claimErr || !claimed) {
    return {
      ok: false,
      error: "This intake record is already being converted or has been linked.",
    };
  }

  const extracted = (intake.extracted_payload ?? {}) as {
    position?: {
      responsibilities?: string[];
      requiredSkills?: string[];
      preferredSkills?: string[];
      experienceMinYears?: number | null;
      experienceMaxYears?: number | null;
    };
    eligibility?: {
      qualifications?: string[];
      acceptedBranches?: string[];
      graduationBatches?: number[];
      academicCriteria?: string | null;
      backlogRestrictions?: string | null;
      otherRequirements?: string[];
    };
    compensation?: {
      ctcMinInr?: number | null;
      ctcMaxInr?: number | null;
      fixedPayInr?: number | null;
      variablePayInr?: number | null;
      stipendMinInr?: number | null;
      stipendMaxInr?: number | null;
      monthlySalaryMinInr?: number | null;
      monthlySalaryMaxInr?: number | null;
      period?: "annual" | "monthly" | "hourly" | null;
      notes?: string | null;
    };
    application?: {
      instructions?: string[];
      deadlineIso?: string | null;
    };
  };

  const baseSlug = slugify(input.title) || "opportunity";
  const uniqueSlug = `${baseSlug}-${Date.now().toString(36).slice(-5)}`;
  const comp = extracted.compensation ?? {};

  const hasStipend = comp.stipendMinInr != null || comp.stipendMaxInr != null;
  const hasCtc = comp.ctcMinInr != null || comp.ctcMaxInr != null;
  const hasMonthly = comp.monthlySalaryMinInr != null || comp.monthlySalaryMaxInr != null;

  const compensationKind = hasStipend
    ? "stipend_range"
    : hasCtc || hasMonthly
      ? "salary_range"
      : "undisclosed";
  const compensationMin = hasStipend
    ? comp.stipendMinInr ?? null
    : hasCtc
      ? comp.ctcMinInr ?? null
      : comp.monthlySalaryMinInr ?? null;
  const compensationMax = hasStipend
    ? comp.stipendMaxInr ?? null
    : hasCtc
      ? comp.ctcMaxInr ?? null
      : comp.monthlySalaryMaxInr ?? null;
  const compensationPeriod =
    compensationKind === "undisclosed"
      ? null
      : hasStipend || hasMonthly
        ? "monthly"
        : comp.period ?? "annual";

  // Keep raw pasted text private for link-only / permission-required sources.
  const canCopyDescription =
    srcJoin?.redistribution_status === "employer_authorized" ||
    srcJoin?.redistribution_status === "licensed_feed" ||
    srcJoin?.redistribution_status === "public_api_permitted" ||
    srcJoin?.redistribution_status === "manual_curation_permitted";

  const descriptionParagraphs =
    canCopyDescription && intake.raw_description
      ? String(intake.raw_description)
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean)
          .slice(0, 40)
      : [input.summary];

  const [requiredSkillIds, preferredSkillIds] = await Promise.all([
    ensureSkillsExist(supabase, extracted.position?.requiredSkills ?? []),
    ensureSkillsExist(supabase, extracted.position?.preferredSkills ?? []),
  ]);

  const experienceBand =
    extracted.position?.experienceMinYears === 0 ? "fresher" : "any";

  const created = await upsertOpportunityAction({
    companyId: input.companyId,
    title: input.title,
    slug: uniqueSlug,
    summary: input.summary,
    descriptionParagraphs,
    responsibilities: extracted.position?.responsibilities ?? [],
    requiredSkillIds,
    preferredSkillIds,
    education: extracted.eligibility?.qualifications ?? [],
    acceptedBranches: extracted.eligibility?.acceptedBranches ?? [],
    graduationBatches: extracted.eligibility?.graduationBatches ?? [],
    academicRequirements: extracted.eligibility?.academicCriteria ?? null,
    backlogPolicy: extracted.eligibility?.backlogRestrictions ?? null,
    eligibilityNotes: extracted.eligibility?.otherRequirements ?? [],
    experienceBand,
    minExperienceYears: extracted.position?.experienceMinYears ?? null,
    maxExperienceYears: extracted.position?.experienceMaxYears ?? null,
    compensationKind,
    compensationMin,
    compensationMax,
    fixedPayInr: comp.fixedPayInr ?? null,
    variablePayInr: comp.variablePayInr ?? null,
    compensationPeriod,
    compensationNotes: comp.notes ?? null,
    locationIds: input.locationIds,
    workMode: input.workMode,
    employmentType: input.employmentType,
    status: targetStatus,
    applicationDeadline: extracted.application?.deadlineIso
      ? `${extracted.application.deadlineIso}T18:29:00.000Z`
      : null,
    applicationInstructions: extracted.application?.instructions ?? [],
    officialApplicationUrl: (intake.official_application_url as string | null) ?? null,
    initialSourceId: (intake.source_id as string | null) ?? null,
    initialSourceUrl: (intake.source_url as string | null) ?? null,
    initialExternalJobId: (intake.external_job_id as string | null) ?? null,
    statusChangeReason:
      targetStatus === "published"
        ? "Approved and published from Intake Workspace after admin review."
        : "Created as draft from Intake Workspace for final review.",
  });

  if (!created.ok || !created.data) {
    // Release the atomic intake claim so the admin can fix validation errors and retry.
    await supabase
      .from("job_intake_records")
      .update({ intake_status: previousIntakeStatus })
      .eq("id", intake.id)
      .is("linked_opportunity_id", null);
    const firstField = created.fieldErrors
      ? Object.entries(created.fieldErrors).find(
          ([, msgs]) => Array.isArray(msgs) && msgs.length > 0
        )
      : undefined;
    return {
      ok: false,
      error: firstField
        ? `${created.error ?? "Validation failed."} (${firstField[0]}: ${firstField[1][0]})`
        : (created.error ?? "Failed to create opportunity."),
      fieldErrors: created.fieldErrors,
    };
  }

  const { error: linkErr } = await supabase
    .from("job_intake_records")
    .update({
      intake_status: "converted",
      linked_opportunity_id: created.data.id,
      company_id: safeInput.companyId,
    })
    .eq("id", intake.id);
  if (linkErr) {
    return {
      ok: false,
      error: formatAdminDbError(
        linkErr,
        "Opportunity created, but linking it back to the intake record failed."
      ),
    };
  }

  // Also ensure created_by audit continuity (no-op if unchanged)
  void session;
  revalidatePublicCatalog();
  return {
    ok: true,
    data: { opportunityId: created.data.id, slug: created.data.slug },
  };
}

export async function archiveIntakeRecordAction(
  intakeId: string
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!ACTION_UUID_RE.test(intakeId)) {
    return { ok: false, error: "Invalid intake record ID." };
  }

  const { data: existing } = await guard.ctx.supabase
    .from("job_intake_records")
    .select("intake_status")
    .eq("id", intakeId)
    .maybeSingle();
  if (
    existing &&
    (existing.intake_status === "converted" ||
      existing.intake_status === "attached_source")
  ) {
    return {
      ok: false,
      error: "Converted or attached intake records cannot be archived.",
    };
  }

  const { error } = await guard.ctx.supabase
    .from("job_intake_records")
    .update({ intake_status: "archived" })
    .eq("id", intakeId)
    .not("intake_status", "in", "(converted,attached_source)");

  if (error) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Failed to archive intake record."),
    };
  }
  revalidatePublicCatalog();
  return { ok: true };
}

const ACTION_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function deleteOpportunityAction(
  opportunityId: string,
  reason?: string
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  if (!ACTION_UUID_RE.test(opportunityId)) {
    return { ok: false, error: "Invalid opportunity ID." };
  }

  const { supabase, session } = guard.ctx;
  const { data: existing, error: readErr } = await supabase
    .from("opportunities")
    .select(
      "id, title, slug, status, company_id, companies ( name ), source_references ( external_job_id )"
    )
    .eq("id", opportunityId)
    .maybeSingle();

  if (readErr || !existing) {
    return { ok: false, error: "Opportunity not found." };
  }

  const currentStatus = existing.status as OpportunityStatus;
  if (currentStatus !== "draft") {
    return {
      ok: false,
      error:
        "Only draft opportunities can be permanently deleted. Use Close or Archive for published, closing, closed, or archived listings to preserve history.",
    };
  }

  const joinedCompany = existing.companies as unknown as { name: string } | null;
  const joinedRefs = (existing.source_references ?? []) as unknown as Array<{
    external_job_id: string | null;
  }>;
  const externalJobIds = Array.from(
    new Set(
      joinedRefs
        .map((r) => r.external_job_id?.trim())
        .filter((v): v is string => Boolean(v))
    )
  );
  const cleanReason = reason?.trim().slice(0, 300) || null;

  // Delete only when still a draft and confirm a row was removed before
  // persisting the permanent deletion audit entry.
  const { data: deletedRow, error: deleteErr } = await supabase
    .from("opportunities")
    .delete()
    .eq("id", opportunityId)
    .eq("status", "draft")
    .select("id")
    .maybeSingle();

  if (deleteErr) {
    return {
      ok: false,
      error: formatAdminDbError(deleteErr, "Failed to delete draft opportunity."),
    };
  }
  if (!deletedRow) {
    return {
      ok: false,
      error:
        "This opportunity could not be deleted because it was already removed or its status changed from draft.",
    };
  }

  // Record append-only deletion audit entry.
  const { error: auditErr } = await supabase
    .from("opportunity_deletion_audit")
    .insert({
      opportunity_id: existing.id as string,
      title: existing.title as string,
      slug: existing.slug as string,
      company_id: (existing.company_id as string | null) ?? null,
      company_name: joinedCompany?.name ?? "Unknown company",
      former_status: currentStatus,
      external_job_ids: externalJobIds,
      reason: cleanReason,
      deleted_by_admin_id: session.adminId,
    });

  if (auditErr) {
    console.error("Failed to record opportunity deletion audit:", auditErr.code);
  }

  const extraPaths = existing.slug
    ? [`/opportunities/${existing.slug as string}`]
    : [];
  revalidatePublicCatalog(extraPaths);
  return { ok: true };
}

export async function deleteIntakeRecordAction(
  intakeId: string
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  if (!ACTION_UUID_RE.test(intakeId)) {
    return { ok: false, error: "Invalid intake record ID." };
  }

  const { data: existing } = await guard.ctx.supabase
    .from("job_intake_records")
    .select("intake_status")
    .eq("id", intakeId)
    .maybeSingle();

  if (
    existing &&
    (existing.intake_status === "converted" ||
      existing.intake_status === "attached_source") &&
    guard.ctx.session.role !== "super_admin"
  ) {
    return {
      ok: false,
      error:
        "Only a super admin can permanently delete converted or attached intake records.",
    };
  }

  const { error } = await guard.ctx.supabase
    .from("job_intake_records")
    .delete()
    .eq("id", intakeId);

  if (error) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Failed to delete intake record."),
    };
  }
  revalidatePublicCatalog();
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Milestone 4: Bulk CSV Import (Draft / Intake-Only — Never Auto-Publishes)  */
/* -------------------------------------------------------------------------- */

export async function createCsvImportBatchAction(input: {
  fileName: string;
  fileSizeBytes: number;
  sourceId: string | null;
  columnMapping: CsvColumnMapping;
  parsedRows: Array<{ rowNumber: number; data: Record<string, string> }>;
}): Promise<
  ActionResult<{
    batchId: string;
    summary: {
      totalRows: number;
      validRows: number;
      invalidRows: number;
      duplicateRows: number;
      unknownCompanyRows: number;
    };
  }>
> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  if (input.parsedRows.length === 0) {
    return { ok: false, error: "CSV contains no data rows to validate." };
  }
  if (input.parsedRows.length > 1000) {
    return { ok: false, error: "Upload at most 1,000 rows per import batch." };
  }

  const { supabase, session } = guard.ctx;

  const [{ data: companiesData }, existingDuplicates] = await Promise.all([
    supabase.from("companies").select("id, name"),
    listDuplicateProbeRecords(supabase),
  ]);

  const companies = (companiesData ?? []) as Array<{ id: string; name: string }>;
  const validated = validateCsvImportRows(
    input.parsedRows,
    input.columnMapping,
    companies,
    existingDuplicates
  );

  const errorSummary = validated.rows
    .filter((r) => r.validationErrors.length > 0)
    .slice(0, 50)
    .map((r) => ({
      rowNumber: r.rowNumber,
      message: r.validationErrors.join("; "),
    }));

  const { data: batch, error: batchErr } = await supabase
    .from("job_import_batches")
    .insert({
      file_name: input.fileName.slice(0, 200),
      file_size_bytes: Math.max(0, Math.round(input.fileSizeBytes)),
      source_id: input.sourceId || null,
      column_mapping: input.columnMapping,
      total_rows: validated.totalRows,
      valid_rows: validated.validRows,
      invalid_rows: validated.invalidRows,
      duplicate_rows: validated.duplicateRows,
      unknown_company_rows: validated.unknownCompanyRows,
      imported_rows: 0,
      status: "previewed",
      error_summary: errorSummary,
      created_by_admin_id: session.adminId,
    })
    .select("id")
    .single();

  if (batchErr || !batch) {
    return {
      ok: false,
      error: formatAdminDbError(batchErr, "Failed to save import batch."),
    };
  }

  const batchId = batch.id as string;

  // Insert rows in chunks to keep payloads bounded and responsive.
  const rowPayloads = validated.rows.map((r) => ({
    batch_id: batchId,
    row_number: r.rowNumber,
    raw_data: r.rawData,
    mapped_data: r.mappedData,
    validation_errors: r.validationErrors,
    duplicate_matches: r.duplicateMatches,
    unknown_company: r.unknownCompany,
    disposition: "pending" as const,
  }));

  for (let i = 0; i < rowPayloads.length; i += 100) {
    const chunk = rowPayloads.slice(i, i + 100);
    const { error: rowErr } = await supabase.from("job_import_rows").insert(chunk);
    if (rowErr) {
      await supabase
        .from("job_import_batches")
        .update({ status: "failed" })
        .eq("id", batchId);
      return {
        ok: false,
        error: formatAdminDbError(rowErr, "Failed to store import rows."),
      };
    }
  }

  revalidatePublicCatalog();
  return {
    ok: true,
    data: {
      batchId,
      summary: {
        totalRows: validated.totalRows,
        validRows: validated.validRows,
        invalidRows: validated.invalidRows,
        duplicateRows: validated.duplicateRows,
        unknownCompanyRows: validated.unknownCompanyRows,
      },
    },
  };
}

/**
 * Commits a previewed CSV batch STRICTLY into private `job_intake_records`
 * (`draft_intake` or `duplicate_flagged`). NEVER auto-publishes opportunities.
 */
export async function commitCsvImportBatchAction(input: {
  batchId: string;
  includeDuplicatesAsFlagged?: boolean;
}): Promise<ActionResult<{ importedCount: number; skippedCount: number }>> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const commitSchema = z.object({
    batchId: z.string().uuid("Invalid batch ID."),
    includeDuplicatesAsFlagged: z.boolean().optional(),
  });
  const parsedCommit = commitSchema.safeParse(input);
  if (!parsedCommit.success) {
    return { ok: false, error: "Invalid import batch request." };
  }

  const { supabase, session } = guard.ctx;

  const { data: batch, error: batchErr } = await supabase
    .from("job_import_batches")
    .select("id, source_id, status")
    .eq("id", parsedCommit.data.batchId)
    .maybeSingle();

  if (batchErr || !batch) {
    return { ok: false, error: "Import batch not found." };
  }
  if (batch.status !== "previewed") {
    return {
      ok: false,
      error:
        batch.status === "importing"
          ? "This import batch is currently being imported."
          : "This import batch has already been committed.",
    };
  }

  // Atomically claim the batch so concurrent commits cannot double-insert rows.
  const { data: claimedBatch, error: claimBatchErr } = await supabase
    .from("job_import_batches")
    .update({ status: "importing" })
    .eq("id", parsedCommit.data.batchId)
    .eq("status", "previewed")
    .select("id")
    .maybeSingle();
  if (claimBatchErr || !claimedBatch) {
    return {
      ok: false,
      error: "This import batch is already being imported or has been committed.",
    };
  }

  const rows = await listJobImportRows(supabase, parsedCommit.data.batchId, 1000);
  let importedCount = 0;
  let skippedCount = 0;

  for (const row of rows) {
    if (row.validationErrors.length > 0) {
      skippedCount += 1;
      await supabase
        .from("job_import_rows")
        .update({ disposition: "skipped_invalid" })
        .eq("id", row.id);
      continue;
    }

    const isDup = row.duplicateMatches.length > 0;
    if (isDup && !input.includeDuplicatesAsFlagged) {
      skippedCount += 1;
      await supabase
        .from("job_import_rows")
        .update({ disposition: "skipped_duplicate" })
        .eq("id", row.id);
      continue;
    }

    const mapped = row.mappedData as {
      title?: string;
      companyName?: string;
      matchedCompanyId?: string | null;
      sourceUrl?: string | null;
      officialApplicationUrl?: string | null;
      externalJobId?: string | null;
      employmentType?: EmploymentType | null;
      workMode?: WorkMode | null;
      locationText?: string | null;
      rawDescription?: string;
      adminNotes?: string | null;
    };

    const { data: intake, error: insErr } = await supabase
      .from("job_intake_records")
      .insert({
        title: mapped.title ?? null,
        company_id: mapped.matchedCompanyId ?? null,
        proposed_company_name: mapped.companyName ?? null,
        source_id: (batch.source_id as string | null) ?? null,
        source_url: mapped.sourceUrl ?? null,
        official_application_url: mapped.officialApplicationUrl ?? null,
        external_job_id: mapped.externalJobId ?? null,
        employment_type: mapped.employmentType ?? null,
        work_mode: mapped.workMode ?? null,
        location_text: mapped.locationText ?? null,
        raw_description: mapped.rawDescription ?? "",
        admin_notes: mapped.adminNotes ?? `Imported from CSV batch ${input.batchId} row ${row.rowNumber}.`,
        intake_status: isDup ? "duplicate_flagged" : "draft_intake",
        duplicate_matches: row.duplicateMatches,
        import_batch_id: input.batchId,
        created_by_admin_id: session.adminId,
      })
      .select("id")
      .single();

    if (insErr || !intake) {
      skippedCount += 1;
      await supabase
        .from("job_import_rows")
        .update({
          disposition: "skipped_invalid",
          validation_errors: [
            ...row.validationErrors,
            formatAdminDbError(insErr, "Could not import this row."),
          ],
        })
        .eq("id", row.id);
      continue;
    }

    importedCount += 1;
    await supabase
      .from("job_import_rows")
      .update({
        disposition: "imported_intake",
        intake_record_id: intake.id as string,
      })
      .eq("id", row.id);
  }

  await supabase
    .from("job_import_batches")
    .update({
      imported_rows: importedCount,
      status: skippedCount > 0 ? "completed_with_errors" : "completed",
      completed_at: new Date().toISOString(),
    })
    .eq("id", input.batchId);

  revalidatePublicCatalog();
  return { ok: true, data: { importedCount, skippedCount } };
}

/* -------------------------------------------------------------------------- */
/* Milestone 5: Authorized Source Integrations & Manual Synchronization       */
/* -------------------------------------------------------------------------- */

export async function upsertSourceIntegrationConfigAction(
  rawInput: unknown
): Promise<ActionResult<{ id: string }>> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const parsed = sourceIntegrationConfigSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    const firstMsg = Object.values(fieldErrors).flat()[0];
    return {
      ok: false,
      error: firstMsg || "Please fix the integration configuration fields.",
      fieldErrors,
    };
  }

  const input = parsed.data;
  const { supabase, session } = guard.ctx;

  // Verify discovery source governance before saving
  const { data: sourceRow, error: srcErr } = await supabase
    .from("job_sources")
    .select("id, source_category, redistribution_status")
    .eq("id", input.sourceId)
    .maybeSingle();

  if (srcErr || !sourceRow) {
    return { ok: false, error: "Selected discovery source does not exist." };
  }

  const srcCat = sourceRow.source_category as SourceCategory;
  const srcRights = sourceRow.redistribution_status as SourceRedistributionStatus;

  const srcPolicy = evaluateIntakeSourcePolicy(srcCat, srcRights);
  if (
    isProviderRestrictedCategory(srcCat) ||
    srcRights === "restricted_no_republication" ||
    srcRights === "permission_required" ||
    srcRights === "link_only_reference"
  ) {
    if (input.isActive && input.provider !== "manual_only") {
      return {
        ok: false,
        error:
          srcPolicy.message ||
          "This discovery source does not permit automated synchronization. Use manual curation instead.",
      };
    }
    if (input.allowFullDescription) {
      return {
        ok: false,
        error:
          "Full description ingestion is disabled for link-only or permission-required sources.",
      };
    }
  }

  // Determine truthful authorization/health status without pretending unconfigured connectors are live
  const credStatus = getProviderCredentialStatuses().find(
    (c) => c.provider === input.provider
  );
  const missingCreds = Boolean(credStatus?.requiresCredentials && !credStatus.configured);

  let effectiveAuthStatus = input.authorizationStatus;
  let effectiveActive = input.isActive;
  let effectiveHealth: string | null = null;

  if (input.provider === "manual_only") {
    effectiveActive = false;
    effectiveAuthStatus = "restricted";
    effectiveHealth = "restricted";
  } else if (missingCreds) {
    effectiveActive = false;
    effectiveAuthStatus = "awaiting_credentials";
    effectiveHealth = "awaiting_credentials";
  } else if (input.confirmAuthorization) {
    effectiveAuthStatus = "authorized";
  } else {
    effectiveActive = false;
    effectiveAuthStatus = "awaiting_authorization";
    effectiveHealth = "awaiting_authorization";
  }

  const nowIso = new Date().toISOString();
  const payload = {
    source_id: input.sourceId,
    company_id: input.companyId,
    provider: input.provider,
    display_label: input.displayLabel,
    board_identifier: input.boardIdentifier,
    region_variant: input.regionVariant,
    public_board_url: input.publicBoardUrl,
    authorization_method: input.authorizationMethod,
    authorization_status: effectiveAuthStatus,
    authorization_confirmed_at: input.confirmAuthorization ? nowIso : null,
    authorization_confirmed_by_admin_id: input.confirmAuthorization
      ? session.adminId
      : null,
    terms_url: input.termsUrl,
    retain_raw_payload: input.retainRawPayload,
    allow_full_description: input.allowFullDescription,
    sync_interval_minutes: input.syncIntervalMinutes,
    max_pages_per_run: input.maxPagesPerRun,
    is_active: effectiveActive,
    next_scheduled_sync_at: effectiveActive
      ? computeNextScheduledSyncAt(input.syncIntervalMinutes)
      : null,
    ...(effectiveHealth !== null || !input.id
      ? { last_health_status: effectiveHealth ?? "unknown" }
      : {}),
  };

  let savedId = input.id ?? null;
  if (savedId) {
    const { error } = await supabase
      .from("source_integration_configs")
      .update(payload)
      .eq("id", savedId);
    if (error) {
      return {
        ok: false,
        error: formatAdminDbError(error, "Failed to update integration configuration."),
      };
    }
  } else {
    const { data, error } = await supabase
      .from("source_integration_configs")
      .insert({ ...payload, created_by_admin_id: session.adminId })
      .select("id")
      .single();
    if (error || !data) {
      return {
        ok: false,
        error: formatAdminDbError(error, "Failed to save integration configuration."),
      };
    }
    savedId = data.id as string;
  }

  revalidatePublicCatalog();
  return { ok: true, data: { id: savedId } };
}

export async function toggleSourceIntegrationActiveAction(
  configId: string,
  nextActive: boolean
): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const { supabase } = guard.ctx;
  const loaded = await getSourceIntegrationConfigWithRuntime(supabase, configId);
  if (!loaded) {
    return { ok: false, error: "Integration configuration not found." };
  }

  const { config } = loaded;
  if (nextActive) {
    if (
      config.provider === "manual_only" ||
      isProviderRestrictedCategory(config.sourceCategory) ||
      config.redistributionStatus === "restricted_no_republication"
    ) {
      return { ok: false, error: "Restricted sources cannot be activated for automated sync." };
    }
    if (!config.authorizationConfirmedAt) {
      return {
        ok: false,
        error: "Open Edit and confirm employer/provider authorization before resuming sync.",
      };
    }
    const credStatus = getProviderCredentialStatuses().find(
      (c) => c.provider === config.provider
    );
    if (credStatus?.requiresCredentials && !credStatus.configured) {
      return {
        ok: false,
        error: "This provider is not currently connected. Keep it paused until access is enabled.",
      };
    }
  }

  const { error } = await supabase
    .from("source_integration_configs")
    .update({
      is_active: nextActive,
      next_scheduled_sync_at: nextActive
        ? computeNextScheduledSyncAt(config.syncIntervalMinutes)
        : null,
    })
    .eq("id", configId);

  if (error) {
    return {
      ok: false,
      error: formatAdminDbError(error, "Failed to update integration status."),
    };
  }
  revalidatePublicCatalog();
  return { ok: true };
}

export async function testSourceIntegrationConnectionAction(
  configId: string
): Promise<
  ActionResult<{
    status: string;
    message: string;
    requestsMade: number;
    latencyMs: number;
  }>
> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const { supabase, session } = guard.ctx;
  const loaded = await getSourceIntegrationConfigWithRuntime(supabase, configId);
  if (!loaded) return { ok: false, error: "Integration configuration not found." };

  const { config, sourceIsActive } = loaded;
  const connector = getConnector(config.provider);
  if (!connector) {
    return { ok: false, error: "No automated connector exists for manual-only sources." };
  }

  const startMs = Date.now();
  const health = await connector.healthCheck({
    id: config.id,
    sourceId: config.sourceId,
    sourceCategory: config.sourceCategory ?? "other_permitted",
    redistributionStatus: config.redistributionStatus ?? "permission_required",
    sourceIsActive,
    companyId: config.companyId,
    companyName: config.companyName,
    provider: config.provider,
    displayLabel: config.displayLabel,
    boardIdentifier: config.boardIdentifier,
    regionVariant: config.regionVariant,
    publicBoardUrl: config.publicBoardUrl,
    authorizationStatus: config.authorizationStatus,
    authorizationConfirmedAt: config.authorizationConfirmedAt,
    retainRawPayload: config.retainRawPayload,
    allowFullDescription: config.allowFullDescription,
    maxPagesPerRun: config.maxPagesPerRun,
    isActive: config.isActive,
  });

  const nowIso = new Date().toISOString();
  await supabase
    .from("source_integration_configs")
    .update({
      last_health_status: health.status,
      last_health_checked_at: nowIso,
      ...(health.ok
        ? { last_error_message: null }
        : { last_error_message: sanitizeProviderError(health.message) }),
    })
    .eq("id", config.id);

  // Record lightweight health check audit entry
  await supabase.from("source_sync_runs").insert({
    integration_config_id: config.id,
    source_id: config.sourceId,
    provider: config.provider,
    trigger_type: "health_check",
    status: health.ok
      ? "succeeded"
      : health.status === "awaiting_credentials" || health.status === "awaiting_authorization"
        ? "skipped"
        : "failed",
    requests_made: health.requestsMade,
    rate_limit_events: health.rateLimitEvents,
    error_summary: health.ok ? null : sanitizeProviderError(health.message),
    duration_ms: Date.now() - startMs,
    started_by_admin_id: session.adminId,
    started_at: nowIso,
    finished_at: nowIso,
  });

  revalidatePublicCatalog();
  return {
    ok: health.ok,
    error: health.ok ? undefined : health.message,
    data: {
      status: health.status,
      message: health.message,
      requestsMade: health.requestsMade,
      latencyMs: health.latencyMs,
    },
  };
}

export async function runSourceIntegrationSyncAction(
  configId: string
): Promise<ActionResult<IngestionPipelineResult>> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const { supabase, session } = guard.ctx;
  const loaded = await getSourceIntegrationConfigWithRuntime(supabase, configId);
  if (!loaded) return { ok: false, error: "Integration configuration not found." };

  const { config, sourceIsActive } = loaded;
  const connector = getConnector(config.provider);
  const persistence = createSupabaseIngestionPersistence(
    supabase,
    config.syncIntervalMinutes
  );

  const result = await runIngestionPipeline({
    config: {
      id: config.id,
      sourceId: config.sourceId,
      sourceCategory: config.sourceCategory ?? "other_permitted",
      redistributionStatus: config.redistributionStatus ?? "permission_required",
      sourceIsActive,
      companyId: config.companyId,
      companyName: config.companyName,
      provider: config.provider,
      displayLabel: config.displayLabel,
      boardIdentifier: config.boardIdentifier,
      regionVariant: config.regionVariant,
      publicBoardUrl: config.publicBoardUrl,
      authorizationStatus: config.authorizationStatus,
      authorizationConfirmedAt: config.authorizationConfirmedAt,
      retainRawPayload: config.retainRawPayload,
      allowFullDescription: config.allowFullDescription,
      maxPagesPerRun: config.maxPagesPerRun,
      isActive: config.isActive,
    },
    connector,
    persistence,
    triggerType: "manual",
    adminId: session.adminId,
  });

  revalidatePublicCatalog();
  if (!result.ok) {
    return {
      ok: false,
      error: result.errorMessage ?? "Synchronization failed.",
      data: result,
    };
  }
  return { ok: true, data: result };
}

// ---------------------------------------------------------------------------
// Milestone 7: Admin Notification Management (AAL2/MFA enforced)
// ---------------------------------------------------------------------------

export async function sendAdminTestEmailAction(input: {
  confirmSelfSend: boolean;
}): Promise<ActionResult<{ mode: "live" | "test_mode"; message: string }>> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const parsed = adminTestEmailSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please confirm sending a diagnostic email to your signed-in admin address.",
    };
  }

  const { supabase, session } = guard.ctx;
  const provider = getConfiguredEmailProvider();
  const timestampIst = formatDateTimeIST(new Date().toISOString());
  const content = buildAdminTestEmail({
    siteName: siteConfig.name,
    adminEmail: session.email,
    timestampIst,
    providerLabel: provider.isLiveConfigured ? "Resend (live)" : "Mock (unconfigured)",
  });

  const sendRes = await provider.send({
    to: session.email,
    subject: content.subject,
    html: content.html,
    text: content.text,
  });

  const dedupeKey = `admin_test:${session.adminId}:${Date.now()}`;
  await supabase.from("notification_delivery_events").insert({
    subscription_id: null,
    opportunity_id: null,
    digest_id: null,
    notification_type: "admin_test",
    status: !sendRes.ok ? "failed" : sendRes.mode === "live" ? "sent" : "test_mode",
    dedupe_key: dedupeKey,
    provider: sendRes.provider,
    provider_message_id: sendRes.ok ? sendRes.messageId : null,
    attempt_count: 1,
    last_error: sendRes.ok ? null : sendRes.error,
    metadata_json: {
      adminId: session.adminId,
      recipientMasked: maskEmailForLog(session.email),
    },
    sent_at: sendRes.ok && sendRes.mode === "live" ? new Date().toISOString() : null,
  });

  revalidatePath("/admin/notifications");

  if (!sendRes.ok) {
    return { ok: false, error: sendRes.error };
  }

  if (sendRes.mode === "test_mode") {
    return {
      ok: true,
      data: {
        mode: "test_mode",
        message:
          "Diagnostic event logged in preview mode. Outbound email delivery is disabled, so no email was sent.",
      },
    };
  }

  return {
    ok: true,
    data: {
      mode: "live",
      message: `Test email accepted by ${sendRes.provider} for ${maskEmailForLog(session.email)}.`,
    },
  };
}

export async function addManualEmailSuppressionAction(input: {
  email: string;
  notes?: string;
}): Promise<ActionResult> {
  const guard = await requireAdminActionAccess(["super_admin", "curator"]);
  if (!guard.ok) return { ok: false, error: guard.error };

  const normalized = input.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized) || normalized.length > 254) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  const nowIso = new Date().toISOString();
  const { error } = await guard.ctx.supabase.from("email_suppression_list").upsert(
    {
      email_normalized: normalized,
      reason: "manual",
      notes: input.notes?.trim().slice(0, 500) || "Added manually by administrator",
      updated_at: nowIso,
    },
    { onConflict: "email_normalized" }
  );

  if (error) {
    return { ok: false, error: "Failed to suppress email address." };
  }

  // Also ensure any matching subscription is marked unsubscribed immediately.
  await guard.ctx.supabase
    .from("email_alert_subscriptions")
    .update({ status: "unsubscribed", unsubscribed_at: nowIso, updated_at: nowIso })
    .eq("email_normalized", normalized);

  revalidatePath("/admin/notifications");
  return { ok: true };
}
