import "server-only";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminRole } from "@/types/domain";
import {
  getAdminEmailAllowlist,
  getSupabasePublicConfig,
  isAdminAuthEnabled,
} from "@/lib/env";
import { createSupabaseAuthServerClient } from "@/lib/supabase/server";
import {
  evaluateAdminAccess,
  type AdminAssuranceLevel,
  type AdminSessionResult,
} from "@/lib/admin-auth-core";

export type { AdminAssuranceLevel, AdminSessionResult } from "@/lib/admin-auth-core";

export interface AuthorizedAdminContext {
  session: Extract<AdminSessionResult, { authorized: true }>;
  supabase: SupabaseClient;
}

export interface PendingAdminMfaContext {
  adminId: string;
  authUserId: string;
  email: string;
  role: AdminRole;
  mfaRequired: boolean;
  currentAal: AdminAssuranceLevel;
  nextAal: AdminAssuranceLevel;
  supabase: SupabaseClient;
}

/**
 * Verifies the current Supabase Auth session server-side using `auth.getUser()`
 * (never trusting unverified cookies/`getSession()` alone), checks the
 * Authenticator Assurance Level (AAL) via Supabase MFA APIs, and confirms the
 * user has an active record in `public.admin_accounts` plus optional
 * `ADMIN_EMAIL_ALLOWLIST`.
 */
export async function getAdminSession(
  allowedRoles?: AdminRole[]
): Promise<AdminSessionResult> {
  const authEnabled = isAdminAuthEnabled();
  const publicConfig = getSupabasePublicConfig();

  if (!authEnabled) {
    return { authorized: false, reason: "disabled" };
  }

  if (!publicConfig) {
    return { authorized: false, reason: "unconfigured" };
  }

  const supabase = await createSupabaseAuthServerClient();
  if (!supabase) {
    return { authorized: false, reason: "unconfigured" };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { authorized: false, reason: "unauthenticated" };
  }

  // Protected by RLS policy `admin_read_own_account` (auth_user_id = auth.uid()),
  // which allows an AAL1 admin to inspect ONLY their own row so we can enforce
  // `mfa_required` and redirect safely to `/admin/mfa`.
  const { data: account, error: accountError } = await supabase
    .from("admin_accounts")
    .select("id, auth_user_id, email, role, is_active, mfa_required")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (accountError) {
    return { authorized: false, reason: "forbidden" };
  }

  // Verify AAL cryptographically against Supabase Auth when checking MFA state.
  // Passing null/falling back to 'aal1' on error ensures fail-closed behavior.
  const { data: aalData, error: aalError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  const currentAal: AdminAssuranceLevel | null =
    !aalError && aalData?.currentLevel === "aal2"
      ? "aal2"
      : !aalError && aalData?.currentLevel === "aal1"
        ? "aal1"
        : null;
  const nextAal: AdminAssuranceLevel | null =
    !aalError && aalData?.nextLevel === "aal2"
      ? "aal2"
      : !aalError && aalData?.nextLevel === "aal1"
        ? "aal1"
        : null;

  return evaluateAdminAccess({
    authEnabled,
    supabaseConfigured: true,
    user: { id: user.id, email: user.email },
    account: account
      ? {
          id: account.id as string,
          auth_user_id: (account.auth_user_id as string | null) ?? null,
          email: account.email as string,
          role: account.role as AdminRole,
          is_active: Boolean(account.is_active),
          mfa_required: Boolean(account.mfa_required),
        }
      : null,
    currentAal,
    nextAal,
    emailAllowlist: getAdminEmailAllowlist(),
    allowedRoles,
  });
}

/**
 * Guard for protected `/admin` Server Components.
 * - Redirects active AAL1 admins who require MFA to `/admin/mfa`.
 * - Redirects unauthenticated or unauthorized visitors cleanly to `/admin/login`.
 */
export async function requireAdminPageAccess(
  allowedRoles?: AdminRole[]
): Promise<AuthorizedAdminContext> {
  const session = await getAdminSession(allowedRoles);
  if (!session.authorized) {
    if (session.reason === "mfa_required") {
      redirect("/admin/mfa");
    }
    const query =
      session.reason === "forbidden" || session.reason === "inactive"
        ? `?error=${session.reason}`
        : "";
    redirect(`/admin/login${query}`);
  }

  const supabase = await createSupabaseAuthServerClient();
  if (!supabase) {
    redirect("/admin/login?error=unconfigured");
  }

  return { session, supabase };
}

/**
 * Guard exclusively for `/admin/mfa` page rendering.
 * Allows active, allowlisted admins at AAL1 to enroll or verify TOTP MFA,
 * while strictly blocking non-admins, inactive accounts, and unauthenticated
 * visitors. Already-AAL2 sessions are redirected into `/admin`.
 */
export async function requireAdminMfaPageAccess(): Promise<PendingAdminMfaContext> {
  const session = await getAdminSession();
  if (session.authorized) {
    redirect("/admin");
  }

  if (session.reason !== "mfa_required" || !session.mfaContext) {
    const query =
      session.reason === "forbidden" || session.reason === "inactive"
        ? `?error=${session.reason}`
        : "";
    redirect(`/admin/login${query}`);
  }

  const supabase = await createSupabaseAuthServerClient();
  if (!supabase) {
    redirect("/admin/login?error=unconfigured");
  }

  return { ...session.mfaContext, supabase };
}

/**
 * Guard for MFA enrollment/challenge Server Actions. Never permits non-admins
 * or inactive accounts to enroll TOTP factors.
 */
export async function requireAdminMfaActionAccess(): Promise<
  | { ok: true; ctx: PendingAdminMfaContext }
  | { ok: false; alreadyVerified?: boolean; error: string }
> {
  const session = await getAdminSession();
  if (session.authorized) {
    return {
      ok: false,
      alreadyVerified: true,
      error: "Multi-factor authentication is already verified for this session.",
    };
  }

  if (session.reason !== "mfa_required" || !session.mfaContext) {
    const messages: Record<typeof session.reason, string> = {
      disabled: "Administrator access is currently disabled.",
      unconfigured: "Database authentication is not configured.",
      unauthenticated: "Your session has expired. Please sign in again.",
      forbidden: "Your account is not authorized to configure administrator MFA.",
      inactive: "This administrator account is inactive.",
      mfa_required: "Unable to initialize MFA verification context. Please sign in again.",
    };
    return { ok: false, error: messages[session.reason] };
  }

  const supabase = await createSupabaseAuthServerClient();
  if (!supabase) {
    return { ok: false, error: "Database authentication is not configured." };
  }

  return { ok: true, ctx: { ...session.mfaContext, supabase } };
}

/**
 * Guard for protected CMS Server Actions. Throws nothing unexpected — returns
 * a structured error when unauthorized or when AAL2 MFA is incomplete so
 * actions always fail closed.
 */
export async function requireAdminActionAccess(
  allowedRoles?: AdminRole[]
): Promise<
  | { ok: true; ctx: AuthorizedAdminContext }
  | { ok: false; error: string }
> {
  const session = await getAdminSession(allowedRoles);
  if (!session.authorized) {
    const messages: Record<typeof session.reason, string> = {
      disabled: "Administrator access is currently disabled.",
      unconfigured: "Database authentication is not configured.",
      unauthenticated: "Your session has expired. Please sign in again.",
      forbidden: "Your account is not authorized to perform this action.",
      inactive: "This administrator account is inactive.",
      mfa_required:
        "Multi-factor authentication (AAL2) is required before performing administrative actions.",
    };
    return { ok: false, error: messages[session.reason] };
  }

  const supabase = await createSupabaseAuthServerClient();
  if (!supabase) {
    return { ok: false, error: "Database authentication is not configured." };
  }

  return { ok: true, ctx: { session, supabase } };
}
