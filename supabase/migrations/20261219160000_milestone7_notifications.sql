-- =============================================================================
-- India Job Radar — Milestone 7: User Engagement & Notification Intelligence
-- =============================================================================
-- Additive migration introducing privacy-first, account-free optional email
-- alert subscriptions (double opt-in), hashed one-time verification tokens,
-- suppression list, idempotent digest tracking, delivery audit events, and
-- rate-limit buckets.
--
-- Security posture:
--   - NO candidate login, NO candidate profile tables, NO resume/college/score
--     storage inside email alert records.
--   - Public / anon visitors have ZERO privileges on all Milestone 7 tables.
--   - Raw/hashed verification tokens (`email_alert_verification_tokens`) and
--     rate-limit counters (`notification_rate_limits`) are strictly
--     service_role-only — even AAL2 administrators cannot read or mutate them.
--   - `email_alert_subscriptions` uses column-level SELECT grants for
--     `authenticated` so `manage_token_hash` and `unsubscribe_token_hash` are
--     never readable through administrator sessions.
--   - `notification_delivery_events` and `notification_digests` revoke DELETE
--     (and UPDATE for delivery events) from `authenticated` to preserve an
--     append-only audit trail.
--   - All admin RLS policies enforce active-admin + allowlist + AAL2 MFA via
--     `(select private.is_active_admin())`.
--   - Existing Milestone 1-6.1 tables and RLS policies remain untouched.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enums
-- -----------------------------------------------------------------------------

do $$ begin
  create type public.alert_subscription_status as enum (
    'pending_verification',
    'active',
    'paused',
    'unsubscribed',
    'bounced'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.alert_frequency as enum (
    'immediate',
    'daily',
    'weekly'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.notification_type as enum (
    'verification',
    'immediate_alert',
    'daily_digest',
    'weekly_digest',
    'deadline_reminder',
    'company_alert',
    'admin_test'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.notification_delivery_status as enum (
    'queued',
    'sent',
    'skipped_suppressed',
    'skipped_duplicate',
    'failed',
    'test_mode'
  );
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 2. email_alert_subscriptions (optional account-free email alerts)
-- -----------------------------------------------------------------------------

create table if not exists public.email_alert_subscriptions (
  id uuid primary key default gen_random_uuid(),
  email_normalized text not null unique
    check (
      email_normalized = lower(btrim(email_normalized))
      and char_length(email_normalized) between 5 and 254
      and email_normalized ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    ),
  status public.alert_subscription_status not null default 'pending_verification',
  frequency public.alert_frequency not null default 'daily',
  -- Stores ONLY public alert filters (keywords, locations, states, experience,
  -- employment types, work modes, skills, categories, company IDs/names).
  -- Never stores college, academic score, backlog status, or resume content.
  criteria_json jsonb not null default '{}'::jsonb
    check (jsonb_typeof(criteria_json) = 'object'),
  notify_immediate boolean not null default false,
  notify_daily boolean not null default true,
  notify_weekly boolean not null default false,
  notify_deadlines boolean not null default true,
  notify_company_alerts boolean not null default false,
  followed_company_ids uuid[] not null default '{}'::uuid[],
  consent_recorded_at timestamptz not null default now(),
  consent_version text not null default 'dpdp-2023-v1'
    check (char_length(consent_version) between 1 and 64),
  verified_at timestamptz,
  paused_at timestamptz,
  unsubscribed_at timestamptz,
  bounced_at timestamptz,
  last_verification_sent_at timestamptz,
  last_digest_sent_at timestamptz,
  -- HMAC-SHA256 digests only; raw opaque tokens are never stored.
  manage_token_hash text unique,
  unsubscribe_token_hash text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_email_alert_subs_status_freq
  on public.email_alert_subscriptions (status, frequency);
create index if not exists idx_email_alert_subs_verified_active
  on public.email_alert_subscriptions (status, notify_immediate, notify_daily, notify_weekly, notify_deadlines, notify_company_alerts)
  where status = 'active';
create index if not exists idx_email_alert_subs_created
  on public.email_alert_subscriptions (created_at desc);

-- -----------------------------------------------------------------------------
-- 3. email_alert_verification_tokens (one-time hashed tokens, server-only)
-- -----------------------------------------------------------------------------

create table if not exists public.email_alert_verification_tokens (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.email_alert_subscriptions(id) on delete cascade,
  token_hash text not null unique
    check (char_length(token_hash) between 32 and 128),
  purpose text not null check (purpose in ('verify', 'manage', 'unsubscribe')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_alert_tokens_sub_purpose
  on public.email_alert_verification_tokens (subscription_id, purpose, created_at desc);
create index if not exists idx_email_alert_tokens_expires
  on public.email_alert_verification_tokens (expires_at)
  where used_at is null;

-- -----------------------------------------------------------------------------
-- 4. email_suppression_list (prevents re-emailing unsubscribed/bounced addresses)
-- -----------------------------------------------------------------------------

create table if not exists public.email_suppression_list (
  id uuid primary key default gen_random_uuid(),
  email_normalized text not null unique
    check (
      email_normalized = lower(btrim(email_normalized))
      and char_length(email_normalized) between 5 and 254
      and email_normalized ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    ),
  reason text not null check (reason in ('unsubscribed', 'hard_bounce', 'complaint', 'manual')),
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_email_suppression_reason_created
  on public.email_suppression_list (reason, created_at desc);

-- -----------------------------------------------------------------------------
-- 5. notification_digests (idempotent IST period executions)
-- -----------------------------------------------------------------------------

create table if not exists public.notification_digests (
  id uuid primary key default gen_random_uuid(),
  digest_type text not null check (digest_type in ('daily', 'weekly')),
  period_key text not null unique
    check (char_length(period_key) between 6 and 64),
  status text not null default 'running'
    check (status in ('running', 'completed', 'partial', 'failed', 'test_mode')),
  recipient_count integer not null default 0 check (recipient_count >= 0),
  sent_count integer not null default 0 check (sent_count >= 0),
  failed_count integer not null default 0 check (failed_count >= 0),
  skipped_count integer not null default 0 check (skipped_count >= 0),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists idx_notification_digests_type_started
  on public.notification_digests (digest_type, started_at desc);

-- -----------------------------------------------------------------------------
-- 6. notification_delivery_events (append-only deduplicated delivery ledger)
-- -----------------------------------------------------------------------------

create table if not exists public.notification_delivery_events (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid references public.email_alert_subscriptions(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  digest_id uuid references public.notification_digests(id) on delete set null,
  notification_type public.notification_type not null,
  status public.notification_delivery_status not null,
  dedupe_key text not null unique
    check (char_length(dedupe_key) between 6 and 255),
  provider text not null default 'mock'
    check (char_length(provider) between 1 and 40),
  provider_message_id text,
  attempt_count integer not null default 1 check (attempt_count between 0 and 10),
  last_error text check (last_error is null or char_length(last_error) <= 500),
  -- Non-sensitive metadata only (never raw email addresses or tokens).
  metadata_json jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata_json) = 'object'),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists idx_notification_events_status_created
  on public.notification_delivery_events (status, created_at desc);
create index if not exists idx_notification_events_sub
  on public.notification_delivery_events (subscription_id, created_at desc)
  where subscription_id is not null;
create index if not exists idx_notification_events_opp
  on public.notification_delivery_events (opportunity_id)
  where opportunity_id is not null;
create index if not exists idx_notification_events_digest
  on public.notification_delivery_events (digest_id)
  where digest_id is not null;

-- -----------------------------------------------------------------------------
-- 7. notification_rate_limits (server-only sliding/fixed window buckets)
-- -----------------------------------------------------------------------------

create table if not exists public.notification_rate_limits (
  id uuid primary key default gen_random_uuid(),
  scope_key text not null check (char_length(scope_key) between 3 and 160),
  window_started_at timestamptz not null,
  request_count integer not null default 1 check (request_count >= 1),
  unique (scope_key, window_started_at)
);

create index if not exists idx_notification_rate_limits_window
  on public.notification_rate_limits (window_started_at);

-- -----------------------------------------------------------------------------
-- 8. Row Level Security & Least-Privilege Grants (AAL2/MFA enforced)
-- -----------------------------------------------------------------------------

alter table public.email_alert_subscriptions enable row level security;
alter table public.email_alert_verification_tokens enable row level security;
alter table public.email_suppression_list enable row level security;
alter table public.notification_digests enable row level security;
alter table public.notification_delivery_events enable row level security;
alter table public.notification_rate_limits enable row level security;

-- Revoke everything first from public, anon, and authenticated.
revoke all on table
  public.email_alert_subscriptions,
  public.email_alert_verification_tokens,
  public.email_suppression_list,
  public.notification_digests,
  public.notification_delivery_events,
  public.notification_rate_limits
from public, anon, authenticated;

-- Trusted server-only access via service_role.
grant select, insert, update, delete on table
  public.email_alert_subscriptions,
  public.email_alert_verification_tokens,
  public.email_suppression_list,
  public.notification_digests,
  public.notification_delivery_events,
  public.notification_rate_limits
to service_role;

-- Column-level SELECT on subscriptions for AAL2 admins:
-- manage_token_hash and unsubscribe_token_hash are intentionally EXCLUDED.
grant select (
  id,
  email_normalized,
  status,
  frequency,
  criteria_json,
  notify_immediate,
  notify_daily,
  notify_weekly,
  notify_deadlines,
  notify_company_alerts,
  followed_company_ids,
  consent_recorded_at,
  consent_version,
  verified_at,
  paused_at,
  unsubscribed_at,
  bounced_at,
  last_verification_sent_at,
  last_digest_sent_at,
  created_at,
  updated_at
) on table public.email_alert_subscriptions to authenticated;

grant update (
  status,
  paused_at,
  unsubscribed_at,
  bounced_at,
  updated_at
) on table public.email_alert_subscriptions to authenticated;

-- Suppression list: admins can inspect and add manual suppressions.
grant select, insert, update on table public.email_suppression_list to authenticated;

-- Digests: read-only history for admins (no UPDATE/DELETE).
grant select on table public.notification_digests to authenticated;

-- Delivery events: append-only for admins (SELECT + INSERT for admin test audit; no UPDATE/DELETE).
grant select, insert on table public.notification_delivery_events to authenticated;

-- NOTE: email_alert_verification_tokens and notification_rate_limits grant NO
-- privileges to anon or authenticated.

-- Policies: email_alert_subscriptions
drop policy if exists "admin_select_email_alert_subscriptions" on public.email_alert_subscriptions;
create policy "admin_select_email_alert_subscriptions" on public.email_alert_subscriptions
  for select to authenticated using ((select private.is_active_admin()));

drop policy if exists "admin_update_email_alert_subscriptions" on public.email_alert_subscriptions;
create policy "admin_update_email_alert_subscriptions" on public.email_alert_subscriptions
  for update to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

-- Policies: email_suppression_list
drop policy if exists "admin_select_email_suppression_list" on public.email_suppression_list;
create policy "admin_select_email_suppression_list" on public.email_suppression_list
  for select to authenticated using ((select private.is_active_admin()));

drop policy if exists "admin_insert_email_suppression_list" on public.email_suppression_list;
create policy "admin_insert_email_suppression_list" on public.email_suppression_list
  for insert to authenticated with check ((select private.is_active_admin()));

drop policy if exists "admin_update_email_suppression_list" on public.email_suppression_list;
create policy "admin_update_email_suppression_list" on public.email_suppression_list
  for update to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

-- Policies: notification_digests
drop policy if exists "admin_select_notification_digests" on public.notification_digests;
create policy "admin_select_notification_digests" on public.notification_digests
  for select to authenticated using ((select private.is_active_admin()));

-- Policies: notification_delivery_events
drop policy if exists "admin_select_notification_delivery_events" on public.notification_delivery_events;
create policy "admin_select_notification_delivery_events" on public.notification_delivery_events
  for select to authenticated using ((select private.is_active_admin()));

drop policy if exists "admin_insert_notification_delivery_events" on public.notification_delivery_events;
create policy "admin_insert_notification_delivery_events" on public.notification_delivery_events
  for insert to authenticated with check ((select private.is_active_admin()));
