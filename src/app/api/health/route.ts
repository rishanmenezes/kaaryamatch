import { NextResponse } from "next/server";
import {
  getEmailProviderConfig,
  getNotificationSecurityConfig,
  getSupabaseConfigStatus,
  resolveDataMode,
} from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Lightweight, non-sensitive production health probe.
 * Exposes boolean readiness flags only — never secrets, keys, emails,
 * or internal project identifiers.
 */
export async function GET() {
  const supabase = getSupabaseConfigStatus();
  const email = getEmailProviderConfig();
  const notif = getNotificationSecurityConfig();
  const dataMode = resolveDataMode();

  return NextResponse.json(
    {
      ok: true,
      timestamp: new Date().toISOString(),
      dataMode,
      checks: {
        supabasePublicConfigured: supabase.isPublicReady,
        supabaseServiceKeyConfigured: supabase.hasServiceRoleKey,
        adminAuthEnabled: supabase.adminAuthEnabled,
        emailProviderConfigured: email.isLiveReady,
        notificationCronConfigured: notif.hasCronSecret,
      },
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
