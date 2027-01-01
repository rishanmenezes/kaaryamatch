import type { AdminRole } from "@/types/domain";

export type AdminAssuranceLevel = "aal1" | "aal2";

export type AdminSessionFailureReason =
  | "disabled"
  | "unconfigured"
  | "unauthenticated"
  | "forbidden"
  | "inactive"
  | "mfa_required";

export type AdminSessionResult =
  | {
      authorized: true;
      adminId: string;
      authUserId: string;
      email: string;
      role: AdminRole;
      mfaRequired: boolean;
      currentAal: AdminAssuranceLevel;
      nextAal: AdminAssuranceLevel;
    }
  | {
      authorized: false;
      reason: AdminSessionFailureReason;
      /** Populated ONLY when reason === "mfa_required" for an active admin. */
      mfaContext?: {
        adminId: string;
        authUserId: string;
        email: string;
        role: AdminRole;
        mfaRequired: boolean;
        currentAal: AdminAssuranceLevel;
        nextAal: AdminAssuranceLevel;
      };
    };

export interface AdminAccessInput {
  authEnabled: boolean;
  supabaseConfigured: boolean;
  user: { id: string; email?: string | null } | null;
  account: {
    id: string;
    auth_user_id: string | null;
    email: string;
    role: AdminRole;
    is_active: boolean;
    mfa_required: boolean;
  } | null;
  currentAal?: AdminAssuranceLevel | null;
  nextAal?: AdminAssuranceLevel | null;
  emailAllowlist: string[];
  allowedRoles?: AdminRole[];
}

/**
 * Pure, unit-testable authorization evaluator implementing fail-closed
 * administrator verification including mandatory TOTP MFA (AAL2) enforcement.
 * Used by server-side `getAdminSession()`.
 */
export function evaluateAdminAccess(input: AdminAccessInput): AdminSessionResult {
  if (!input.authEnabled) {
    return { authorized: false, reason: "disabled" };
  }

  if (!input.supabaseConfigured) {
    return { authorized: false, reason: "unconfigured" };
  }

  if (!input.user || !input.user.id || !input.user.email) {
    return { authorized: false, reason: "unauthenticated" };
  }

  if (!input.account) {
    return { authorized: false, reason: "forbidden" };
  }

  if (!input.account.is_active) {
    return { authorized: false, reason: "inactive" };
  }

  if (!input.account.auth_user_id || input.account.auth_user_id !== input.user.id) {
    return { authorized: false, reason: "forbidden" };
  }

  const normalizedEmail = input.user.email.trim().toLowerCase();
  if (input.account.email.trim().toLowerCase() !== normalizedEmail) {
    return { authorized: false, reason: "forbidden" };
  }

  if (
    input.emailAllowlist.length > 0 &&
    !input.emailAllowlist.includes(normalizedEmail)
  ) {
    return { authorized: false, reason: "forbidden" };
  }

  if (
    input.allowedRoles &&
    input.allowedRoles.length > 0 &&
    !input.allowedRoles.includes(input.account.role)
  ) {
    return { authorized: false, reason: "forbidden" };
  }

  const aalUnknown = !input.currentAal || !input.nextAal;
  const currentAal: AdminAssuranceLevel =
    input.currentAal === "aal2" ? "aal2" : "aal1";
  const nextAal: AdminAssuranceLevel =
    input.nextAal === "aal2" ? "aal2" : "aal1";

  // Enforce AAL2 whenever the database flag requires MFA, the admin already
  // has a verified second factor enrolled, or AAL status could not be read
  // (fail closed on transient MFA lookup failures).
  const requiresAal2 =
    input.account.mfa_required || nextAal === "aal2" || aalUnknown;
  if (requiresAal2 && currentAal !== "aal2") {
    return {
      authorized: false,
      reason: "mfa_required",
      mfaContext: {
        adminId: input.account.id,
        authUserId: input.user.id,
        email: normalizedEmail,
        role: input.account.role,
        mfaRequired: input.account.mfa_required,
        currentAal,
        nextAal,
      },
    };
  }

  return {
    authorized: true,
    adminId: input.account.id,
    authUserId: input.user.id,
    email: normalizedEmail,
    role: input.account.role,
    mfaRequired: input.account.mfa_required,
    currentAal,
    nextAal,
  };
}
