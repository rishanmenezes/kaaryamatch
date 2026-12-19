import type { Metadata } from "next";
import { requireAdminPageAccess } from "@/lib/admin-auth";
import { getAlertServiceStatus } from "@/lib/notifications/supabase-store";
import { maskEmailForLog } from "@/lib/notifications/tokens";
import {
  NotificationsAdminPanel,
  type NotificationsAdminData,
} from "@/components/admin/notifications-admin-panel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Notifications | Admin CMS",
  robots: { index: false, follow: false },
};

export default async function AdminNotificationsPage() {
  const { supabase, session } = await requireAdminPageAccess();
  const serviceStatus = getAlertServiceStatus();

  // NOTE: Uses explicit column grants — token hashes and verification token
  // table are intentionally inaccessible to administrator sessions.
  const [
    subsRes,
    eventsRes,
    digestsRes,
    suppressedRes,
    sentCountRes,
    failedCountRes,
    queuedCountRes,
    testModeCountRes,
    suppressedCountRes,
  ] = await Promise.all([
    supabase
      .from("email_alert_subscriptions")
      .select("status"),
    supabase
      .from("notification_delivery_events")
      .select("id, notification_type, status, provider, attempt_count, last_error, created_at, sent_at")
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("notification_digests")
      .select("id, digest_type, period_key, status, recipient_count, sent_count, failed_count, skipped_count, started_at, finished_at")
      .order("started_at", { ascending: false })
      .limit(20),
    supabase
      .from("email_suppression_list")
      .select("id, email_normalized, reason, notes, created_at")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("notification_delivery_events")
      .select("id", { count: "exact", head: true })
      .eq("status", "sent"),
    supabase
      .from("notification_delivery_events")
      .select("id", { count: "exact", head: true })
      .eq("status", "failed"),
    supabase
      .from("notification_delivery_events")
      .select("id", { count: "exact", head: true })
      .eq("status", "queued"),
    supabase
      .from("notification_delivery_events")
      .select("id", { count: "exact", head: true })
      .eq("status", "test_mode"),
    supabase
      .from("email_suppression_list")
      .select("id", { count: "exact", head: true }),
  ]);

  const statusCounts = {
    active: 0,
    pending_verification: 0,
    paused: 0,
    unsubscribed: 0,
    bounced: 0,
  };
  for (const row of subsRes.data ?? []) {
    const st = row.status as keyof typeof statusCounts;
    if (st in statusCounts) statusCounts[st] += 1;
  }

  const data: NotificationsAdminData = {
    stats: {
      active: statusCounts.active,
      pendingVerification: statusCounts.pending_verification,
      paused: statusCounts.paused,
      unsubscribed: statusCounts.unsubscribed,
      bounced: statusCounts.bounced,
      sentEvents: sentCountRes.count ?? 0,
      failedEvents: failedCountRes.count ?? 0,
      queuedEvents: queuedCountRes.count ?? 0,
      testModeEvents: testModeCountRes.count ?? 0,
      suppressedCount: suppressedCountRes.count ?? 0,
    },
    serviceStatus,
    adminEmailMasked: maskEmailForLog(session.email),
    digests: (digestsRes.data ?? []).map((d) => ({
      id: d.id as string,
      digestType: d.digest_type as string,
      periodKey: d.period_key as string,
      status: d.status as string,
      recipientCount: Number(d.recipient_count),
      sentCount: Number(d.sent_count),
      failedCount: Number(d.failed_count),
      skippedCount: Number(d.skipped_count),
      startedAt: d.started_at as string,
      finishedAt: (d.finished_at as string | null) ?? null,
    })),
    recentEvents: (eventsRes.data ?? []).map((e) => ({
      id: e.id as string,
      notificationType: e.notification_type as string,
      status: e.status as string,
      provider: e.provider as string,
      attemptCount: Number(e.attempt_count),
      lastError: (e.last_error as string | null) ?? null,
      createdAt: e.created_at as string,
      sentAt: (e.sent_at as string | null) ?? null,
    })),
    suppressed: (suppressedRes.data ?? []).map((s) => ({
      id: s.id as string,
      emailMasked: maskEmailForLog(s.email_normalized as string),
      reason: s.reason as string,
      notes: (s.notes as string | null) ?? null,
      createdAt: s.created_at as string,
    })),
  };

  return <NotificationsAdminPanel data={data} />;
}
