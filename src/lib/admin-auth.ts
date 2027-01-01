import "server-only";
import { cache } from "react";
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

interface RawAdminAuthSnapshot {
  authEnabled: boolean;
  supabase: SupabaseClient | null;
  user: { id: string; email?: string } | null;
  account: {
    id: string;
    auth_user_id: string | null;
    email: string;
    role: AdminRole;
    is_active: boolean;
    mfa_required: boolean;
  } | null;
  currentAal: AdminAssuranceLevel | null;
  nextAal: AdminAssuranceLevel | null;
  failureReason: "disabled" | "unconfigured" | "unauthenticated" | "forbidden" | null;
}

/**
 * Strictly per-request memoized auth verification using React `cache()`.
 * Never shared across requests or users. Always calls `auth.getUser()` against
 * Supabase Auth, and runs `admin_accounts` lookup + AAL verification in
 * parallel to avoid sequential cross-region round-trips.
 */
async function fetchAdminAuthSnapshot(): Promise<RawAdminAuthSnapshot> {
  const authEnabled = isAdminAuthEnabled();
  const publicConfig = getSupabasePublicConfig();

  if (!authEnabled) {
    return {
      authEnabled,
      supabase: null,
      user: null,
      account: null,
      currentAal: null,
      nextAal: null,
      failureReason: "disabled",
    };
  }

  if (!publicConfig) {
    return {
      authEnabled,
      supabase: null,
      user: null,
      account: null,
      currentAal: null,
      nextAal: null,
      failureReason: "unconfigured",
    };
  }

  const supabase = await createSupabaseAuthServerClient();
  if (!supabase) {
    return {
      authEnabled,
      supabase: null,
      user: null,
      account: null,
      currentAal: null,
      nextAal: null,
      failureReason: "unconfigured",
    };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      authEnabled,
      supabase,
      user: null,
      account: null,
      currentAal: null,
      nextAal: null,
      failureReason: "unauthenticated",
    };
  }

  // Run own-row `admin_accounts` check and AAL verification concurrently.
  // Protected by RLS policy `admin_read_own_account` (auth_user_id = auth.uid()),
  // which allows an AAL1 admin to inspect ONLY their own row so we can enforce
  // `mfa_required` and redirect safely to `/admin/mfa`.
  const [accountRes, aalRes] = await Promise.all([
    supabase
      .from("admin_accounts")
      .select("id, auth_user_id, email, role, is_active, mfa_required")
      .eq("auth_user_id", user.id)
      .maybeSingle(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);

  if (accountRes.error) {
    return {
      authEnabled,
      supabase,
      user: { id: user.id, email: user.email },
      account: null,
      currentAal: null,
      nextAal: null,
      failureReason: "forbidden",
    };
  }

  const aalData = aalRes.data;
  const aalError = aalRes.error;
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

  const account = accountRes.data;

  return {
    authEnabled,
    supabase,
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
    failureReason: null,
  };
}

/**
 * Strictly per-request memoized auth verification using React `cache()`.
 * Never shared across requests or users.
 */
const loadAdminAuthSnapshot = cache(fetchAdminAuthSnapshot);

async function resolveAdminSessionWithClient(
  allowedRoles?: AdminRole[],
  options?: { fresh?: boolean }
): Promise<{
  session: AdminSessionResult;
  supabase: SupabaseClient | null;
}> {
  const snap = options?.fresh
    ? await fetchAdminAuthSnapshot()
    : await loadAdminAuthSnapshot();
  if (snap.failureReason) {
    return {
      session: { authorized: false, reason: snap.failureReason },
      supabase: snap.supabase,
    };
  }

  return {
    session: evaluateAdminAccess({
      authEnabled: snap.authEnabled,
      supabaseConfigured: true,
      user: snap.user,
      account: snap.account,
      currentAal: snap.currentAal,
      nextAal: snap.nextAal,
      emailAllowlist: getAdminEmailAllowlist(),
      allowedRoles,
    }),
    supabase: snap.supabase,
  };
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
  const { session } = await resolveAdminSessionWithClient(allowedRoles);
  return session;
}

/**
 * Bypasses per-request `React.cache()` memoization to re-verify session and AAL
 * immediately after an auth/MFA mutation (such as `mfa.challengeAndVerify()`).
 */
export async function getFreshAdminSession(
  allowedRoles?: AdminRole[]
): Promise<AdminSessionResult> {
  const { session } = await resolveAdminSessionWithClient(allowedRoles, {
    fresh: true,
  });
  return session;
}

/**
 * Guard for protected `/admin` Server Components.
 * - Redirects active AAL1 admins who require MFA to `/admin/mfa`.
 * - Redirects unauthenticated or unauthorized visitors cleanly to `/admin/login`.
 */
export async function requireAdminPageAccess(
  allowedRoles?: AdminRole[]
): Promise<AuthorizedAdminContext> {
  const { session, supabase } = await resolveAdminSessionWithClient(allowedRoles);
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
  const { session, supabase } = await resolveAdminSessionWithClient();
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
  const { session, supabase } = await resolveAdminSessionWithClient();
  if (session.authorized) {
    return {
      ok: false,
      alreadyVerified: true,
      error: "Two-factor verification is already complete for this session.",
    };
  }

  if (session.reason !== "mfa_required" || !session.mfaContext) {
    const messages: Record<typeof session.reason, string> = {
      disabled: "Administrator access is currently disabled.",
      unconfigured: "Administrator sign-in is unavailable right now.",
      unauthenticated: "Your session has expired. Please sign in again.",
      forbidden: "Your account is not authorized to configure two-factor verification.",
      inactive: "This administrator account is inactive.",
      mfa_required: "Unable to start verification. Please sign in again.",
    };
    return { ok: false, error: messages[session.reason] };
  }

  if (!supabase) {
    return { ok: false, error: "Administrator sign-in is unavailable right now." };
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
  const { session, supabase } = await resolveAdminSessionWithClient(allowedRoles);
  if (!session.authorized) {
    const messages: Record<typeof session.reason, string> = {
      disabled: "Administrator access is currently disabled.",
      unconfigured: "Administrator sign-in is unavailable right now.",
      unauthenticated: "Your session has expired. Please sign in again.",
      forbidden: "Your account is not authorized to perform this action.",
      inactive: "This administrator account is inactive.",
      mfa_required:
        "Two-factor verification is required before performing administrative actions.",
    };
    return { ok: false, error: messages[session.reason] };
  }

  if (!supabase) {
    return { ok: false, error: "Administrator sign-in is unavailable right now." };
  }

  return { ok: true, ctx: { session, supabase } };
}
