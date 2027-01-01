import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

function applyAdminSecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("X-Frame-Options", "DENY");
  return response;
}

function redirectWithCookies(
  url: URL,
  sourceResponse: NextResponse
): NextResponse {
  const redirectResponse = NextResponse.redirect(url);
  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return applyAdminSecurityHeaders(redirectResponse);
}

/**
 * Next.js 16 network boundary protecting the private /admin area.
 *
 * - Never touches public routes (zero overhead / zero cookies on public reads).
 * - Sets strict noindex/no-store headers on all /admin responses.
 * - Refreshes Supabase Auth session cookies when configured.
 * - Redirects unauthenticated visitors on protected /admin/* subroutes to
 *   /admin/login. Every Server Component and Server Action STILL performs its
 *   own independent authorization check via `admin-auth.ts` + PostgreSQL RLS.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!pathname.startsWith("/admin")) {
    return NextResponse.next();
  }

  const isLoginRoute = pathname === "/admin/login";
  const isSetPasswordRoute = pathname === "/admin/set-password";
  const isMfaRoute = pathname === "/admin/mfa";
  const authEnabled =
    process.env.ADMIN_AUTH_ENABLED?.trim().toLowerCase() === "true";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  // Fail closed to the login status page when admin auth or Supabase is off.
  if (!authEnabled || !supabaseUrl || !supabaseAnonKey) {
    if (isLoginRoute || isSetPasswordRoute) {
      return applyAdminSecurityHeaders(NextResponse.next());
    }
    const loginUrl = new URL("/admin/login", request.url);
    return applyAdminSecurityHeaders(NextResponse.redirect(loginUrl));
  }

  let response = NextResponse.next({
    request: { headers: request.headers },
  });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({
          request: { headers: request.headers },
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
          })
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isLoginRoute && !isSetPasswordRoute) {
    const loginUrl = new URL("/admin/login", request.url);
    return redirectWithCookies(loginUrl, response);
  }

  // Enforce AAL2 upgrade at the proxy layer whenever an authenticated session
  // already has a verified MFA factor enrolled or AAL verification fails
  // (fail closed). Server Components & Actions also enforce
  // `public.admin_accounts.mfa_required` even before enrollment, and
  // PostgreSQL RLS enforces `aal = 'aal2'` at the database layer.
  if (user && !isLoginRoute && !isMfaRoute && !isSetPasswordRoute) {
    const { data: aalData, error: aalError } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const aalUnavailable =
      Boolean(aalError) || !aalData?.currentLevel || !aalData?.nextLevel;
    if (
      aalUnavailable ||
      (aalData?.nextLevel === "aal2" && aalData?.currentLevel !== "aal2")
    ) {
      const mfaUrl = new URL("/admin/mfa", request.url);
      return redirectWithCookies(mfaUrl, response);
    }
  }

  return applyAdminSecurityHeaders(response);
}

export const config = {
  matcher: ["/admin/:path*"],
};
