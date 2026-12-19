/**
 * Scheduling helpers for authorized, active source integrations.
 *
 * Architecture evaluation (Milestone 5):
 * - Current stack: Next.js 16 (self-hosted / Vercel Hobby) + Supabase Free/Pro.
 * - Zero-cost recommendation: keep `sync_interval_minutes` (60-10080) and
 *   `next_scheduled_sync_at` inside PostgreSQL (`source_integration_configs`).
 * - Do NOT start continuous background polling in this milestone.
 * - When the owner authorizes scheduled runs, trigger an idempotent route/Edge
 *   Function protected by `INTEGRATION_CRON_SECRET` via Supabase `pg_cron` or
 *   platform cron (max once per configured interval; partial unique index on
 *   `source_sync_runs` guarantees no overlapping runs for the same board).
 */

export const MIN_SYNC_INTERVAL_MINUTES = 60;
export const MAX_SYNC_INTERVAL_MINUTES = 10080; // 7 days
export const DEFAULT_SYNC_INTERVAL_MINUTES = 360; // 6 hours

export function clampSyncIntervalMinutes(raw: number | null | undefined): number {
  if (!raw || !Number.isFinite(raw)) return DEFAULT_SYNC_INTERVAL_MINUTES;
  return Math.min(
    MAX_SYNC_INTERVAL_MINUTES,
    Math.max(MIN_SYNC_INTERVAL_MINUTES, Math.round(raw))
  );
}

export function computeNextScheduledSyncAt(
  intervalMinutes: number,
  fromDate: Date = new Date()
): string {
  const safeMinutes = clampSyncIntervalMinutes(intervalMinutes);
  return new Date(fromDate.getTime() + safeMinutes * 60 * 1000).toISOString();
}

export interface SchedulableIntegrationRef {
  id: string;
  isActive: boolean;
  authorizationStatus: string;
  nextScheduledSyncAt: string | null;
}

export function getDueScheduledIntegrations<T extends SchedulableIntegrationRef>(
  configs: T[],
  now: Date = new Date()
): T[] {
  const nowMs = now.getTime();
  return configs.filter((cfg) => {
    if (!cfg.isActive) return false;
    if (cfg.authorizationStatus !== "authorized" && cfg.authorizationStatus !== "not_required") {
      return false;
    }
    if (!cfg.nextScheduledSyncAt) return true;
    const dueMs = Date.parse(cfg.nextScheduledSyncAt);
    return Number.isNaN(dueMs) || dueMs <= nowMs;
  });
}

export function formatSyncIntervalLabel(minutes: number): string {
  if (minutes < 120) return `Every ${minutes} min`;
  if (minutes % 1440 === 0) {
    const days = minutes / 1440;
    return days === 1 ? "Daily" : `Every ${days} days`;
  }
  const hours = Math.round(minutes / 60);
  return `Every ${hours} hrs`;
}
