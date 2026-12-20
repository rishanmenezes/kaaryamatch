import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig, getSupabaseServiceConfig } from "@/lib/env";

/**
 * Stateless server-only Supabase client scoped strictly to anonymous read-only
 * RLS policies. Safe for public Server Components (does not touch cookies, so
 * public routes remain clean and cache-friendly).
 */
export function createSupabasePublicServerClient(): SupabaseClient | null {
  const config = getSupabasePublicConfig();
  if (!config) return null;

  return createClient(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Cookie-backed Supabase SSR client used exclusively by the private Admin CMS,
 * admin login/logout, and protected Server Actions. Memoized per request via
 * React `cache()` so nested guards reuse a single client instance.
 *
 * Always operates under the signed-in administrator's JWT so PostgreSQL Row
 * Level Security (RLS) enforces authorization at the database layer.
 */
export const createSupabaseAuthServerClient = cache(
  async (): Promise<SupabaseClient | null> => {
    const config = getSupabasePublicConfig();
    if (!config) return null;

    const cookieStore = await cookies();

    return createServerClient(config.url, config.anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, {
                ...options,
                httpOnly: true,
                sameSite: "lax",
                secure: process.env.NODE_ENV === "production",
              });
            }
          } catch {
            // Server Components cannot mutate cookies during rendering;
            // cookie refreshes happen inside src/proxy.ts and Server Actions.
          }
        },
      },
    });
  }
);

/**
 * Server-only privileged Supabase client for trusted backend jobs or future
 * ingestion workers. NEVER import from Client Components and avoid using for
 * ordinary Admin CMS CRUD (which should run under the admin JWT + RLS).
 */
export function createSupabaseServiceClient(): SupabaseClient | null {
  const config = getSupabaseServiceConfig();
  if (!config) return null;

  return createClient(config.url, config.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
