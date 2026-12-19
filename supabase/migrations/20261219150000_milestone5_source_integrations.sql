-- =============================================================================
-- India Job Radar — Milestone 5: Authorized Job Source Integration Engine
-- =============================================================================
-- Additive migration introducing private, admin-only (AAL2/MFA-enforced)
-- source integration registry, execution monitoring, idempotency tracking,
-- and India-eligibility intake provenance.
--
-- Security posture:
--   - All new tables revoke ALL privileges from PUBLIC and anon and enforce
--     active-admin + allowlist + AAL2 MFA via (select private.is_active_admin()).
--   - API keys/secrets are NEVER stored in PostgreSQL (server-only env vars).
--   - source_sync_runs revokes DELETE from authenticated so sync audit history
--     cannot be erased through application sessions.
--   - Public candidate access and existing Milestone 1-4 RLS policies remain
--     completely untouched.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enums
-- -----------------------------------------------------------------------------

do $$ begin
  create type public.connector_provider as enum (
    'greenhouse',
    'lever',
    'ashby',
    'smartrecruiters',
    'jooble_india',
    'adzuna_india',
    'manual_only'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.integration_auth_status as enum (
    'not_required',
    'authorized',
    'awaiting_authorization',
    'awaiting_credentials',
    'restricted'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.sync_run_status as enum (
    'running',
    'succeeded',
    'partial',
    'failed',
    'blocked',
    'skipped'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.sync_run_trigger as enum (
    'manual',
    'scheduled',
    'health_check'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.geo_eligibility_status as enum (
    'eligible_india',
    'ambiguous_review',
    'rejected_non_india'
  );
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 2. source_integration_configs (employer ATS boards & authorized API feeds)
-- -----------------------------------------------------------------------------

create table if not exists public.source_integration_configs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.job_sources(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  provider public.connector_provider not null,
  display_label text not null,
  board_identifier text,
  region_variant text not null default 'global'
    check (region_variant in ('global', 'eu', 'in')),
  public_board_url text
    check (public_board_url is null or public_board_url ~* '^https?://'),
  authorization_method text,
  authorization_status public.integration_auth_status not null default 'awaiting_authorization',
  authorization_confirmed_at timestamptz,
  authorization_confirmed_by_admin_id uuid references public.admin_accounts(id) on delete set null,
  terms_url text check (terms_url is null or terms_url ~* '^https?://'),
  retain_raw_payload boolean not null default false,
  allow_full_description boolean not null default false,
  sync_interval_minutes integer not null default 360
    check (sync_interval_minutes between 60 and 10080),
  max_pages_per_run integer not null default 5
    check (max_pages_per_run between 1 and 20),
  is_active boolean not null default false,
  next_scheduled_sync_at timestamptz,
  last_sync_at timestamptz,
  last_success_at timestamptz,
  last_failure_at timestamptz,
  last_error_message text,
  last_health_status text not null default 'unknown'
    check (last_health_status in (
      'unknown',
      'healthy',
      'degraded',
      'unhealthy',
      'awaiting_credentials',
      'awaiting_authorization',
      'restricted'
    )),
  last_health_checked_at timestamptz,
  created_by_admin_id uuid references public.admin_accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_active_requires_confirmation
    check (
      is_active = false
      or (
        authorization_confirmed_at is not null
        and authorization_status in ('authorized', 'not_required')
        and provider <> 'manual_only'
      )
    )
);

create unique index if not exists idx_source_integration_provider_board
  on public.source_integration_configs (provider, lower(board_identifier))
  where board_identifier is not null;

create index if not exists idx_source_integration_source
  on public.source_integration_configs (source_id);
create index if not exists idx_source_integration_company
  on public.source_integration_configs (company_id);
create index if not exists idx_source_integration_active_due
  on public.source_integration_configs (is_active, next_scheduled_sync_at asc)
  where is_active = true;
create index if not exists idx_source_integration_confirmed_admin
  on public.source_integration_configs (authorization_confirmed_by_admin_id);
create index if not exists idx_source_integration_created_admin
  on public.source_integration_configs (created_by_admin_id);

do $$ begin
  create trigger trg_source_integration_configs_updated_at
    before update on public.source_integration_configs
    for each row execute function public.set_updated_at();
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 3. source_sync_runs (ingestion execution history, rate limits & run lock)
-- -----------------------------------------------------------------------------

create table if not exists public.source_sync_runs (
  id uuid primary key default gen_random_uuid(),
  integration_config_id uuid not null references public.source_integration_configs(id) on delete cascade,
  source_id uuid references public.job_sources(id) on delete set null,
  provider public.connector_provider not null,
  trigger_type public.sync_run_trigger not null default 'manual',
  status public.sync_run_status not null default 'running',
  requests_made integer not null default 0 check (requests_made >= 0),
  rate_limit_events integer not null default 0 check (rate_limit_events >= 0),
  pages_fetched integer not null default 0 check (pages_fetched >= 0),
  jobs_fetched integer not null default 0 check (jobs_fetched >= 0),
  jobs_eligible_india integer not null default 0 check (jobs_eligible_india >= 0),
  jobs_quarantined_ambiguous integer not null default 0 check (jobs_quarantined_ambiguous >= 0),
  jobs_rejected_non_india integer not null default 0 check (jobs_rejected_non_india >= 0),
  jobs_excluded_unpublished integer not null default 0 check (jobs_excluded_unpublished >= 0),
  duplicates_detected integer not null default 0 check (duplicates_detected >= 0),
  intake_records_created integer not null default 0 check (intake_records_created >= 0),
  intake_records_updated integer not null default 0 check (intake_records_updated >= 0),
  closed_detected_count integer not null default 0 check (closed_detected_count >= 0),
  error_summary text,
  error_details jsonb not null default '[]'::jsonb,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  started_by_admin_id uuid references public.admin_accounts(id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

-- Prevents duplicate concurrent ingestion runs for the same integration board.
create unique index if not exists idx_source_sync_runs_single_running
  on public.source_sync_runs (integration_config_id)
  where status = 'running';

create index if not exists idx_source_sync_runs_config_started
  on public.source_sync_runs (integration_config_id, started_at desc);
create index if not exists idx_source_sync_runs_source_started
  on public.source_sync_runs (source_id, started_at desc);
create index if not exists idx_source_sync_runs_status_started
  on public.source_sync_runs (status, started_at desc);
create index if not exists idx_source_sync_runs_admin
  on public.source_sync_runs (started_by_admin_id);

-- -----------------------------------------------------------------------------
-- 4. source_ingested_items (idempotency, update hash, closure & geo ledger)
-- -----------------------------------------------------------------------------

create table if not exists public.source_ingested_items (
  id uuid primary key default gen_random_uuid(),
  integration_config_id uuid not null references public.source_integration_configs(id) on delete cascade,
  source_id uuid references public.job_sources(id) on delete set null,
  external_job_id text not null,
  content_hash text not null,
  normalized_title text not null,
  source_url text check (source_url is null or source_url ~* '^https?://'),
  application_url text check (application_url is null or application_url ~* '^https?://'),
  geo_status public.geo_eligibility_status not null,
  geo_reason text not null,
  is_listed_active boolean not null default true,
  authoritative_closed_at timestamptz,
  source_updated_at timestamptz,
  intake_record_id uuid references public.job_intake_records(id) on delete set null,
  linked_opportunity_id uuid references public.opportunities(id) on delete set null,
  raw_payload jsonb,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  last_sync_run_id uuid references public.source_sync_runs(id) on delete set null,
  unique (integration_config_id, external_job_id)
);

create index if not exists idx_source_ingested_items_config_active
  on public.source_ingested_items (integration_config_id, is_listed_active);
create index if not exists idx_source_ingested_items_source
  on public.source_ingested_items (source_id);
create index if not exists idx_source_ingested_items_geo
  on public.source_ingested_items (geo_status, last_seen_at desc);
create index if not exists idx_source_ingested_items_intake
  on public.source_ingested_items (intake_record_id);
create index if not exists idx_source_ingested_items_opp
  on public.source_ingested_items (linked_opportunity_id);
create index if not exists idx_source_ingested_items_sync_run
  on public.source_ingested_items (last_sync_run_id);

-- -----------------------------------------------------------------------------
-- 5. Optional provenance columns on job_intake_records
-- -----------------------------------------------------------------------------

alter table public.job_intake_records
  add column if not exists integration_config_id uuid references public.source_integration_configs(id) on delete set null,
  add column if not exists sync_run_id uuid references public.source_sync_runs(id) on delete set null,
  add column if not exists geo_eligibility public.geo_eligibility_status,
  add column if not exists geo_reason text;

create index if not exists idx_job_intake_records_integration_config
  on public.job_intake_records (integration_config_id)
  where integration_config_id is not null;
create index if not exists idx_job_intake_records_sync_run
  on public.job_intake_records (sync_run_id)
  where sync_run_id is not null;
create index if not exists idx_job_intake_records_geo
  on public.job_intake_records (geo_eligibility)
  where geo_eligibility is not null;

-- -----------------------------------------------------------------------------
-- 6. Row Level Security & Least-Privilege Grants (AAL2/MFA enforced)
-- -----------------------------------------------------------------------------

alter table public.source_integration_configs enable row level security;
alter table public.source_sync_runs enable row level security;
alter table public.source_ingested_items enable row level security;

revoke all on table
  public.source_integration_configs,
  public.source_sync_runs,
  public.source_ingested_items
from public, anon, authenticated;

-- Integration board configs: full admin CRUD (protected by AAL2 check + policy)
grant select, insert, update, delete on table
  public.source_integration_configs
to authenticated;

-- Sync runs: audit log — SELECT/INSERT/UPDATE only (no DELETE for authenticated)
grant select, insert, update on table
  public.source_sync_runs
to authenticated;

-- Ingested items ledger: SELECT/INSERT/UPDATE/DELETE for authenticated admins
grant select, insert, update, delete on table
  public.source_ingested_items
to authenticated;

-- Policies: source_integration_configs
drop policy if exists "admin_select_source_integration_configs" on public.source_integration_configs;
create policy "admin_select_source_integration_configs" on public.source_integration_configs
  for select to authenticated using ((select private.is_active_admin()));
drop policy if exists "admin_insert_source_integration_configs" on public.source_integration_configs;
create policy "admin_insert_source_integration_configs" on public.source_integration_configs
  for insert to authenticated with check ((select private.is_active_admin()));
drop policy if exists "admin_update_source_integration_configs" on public.source_integration_configs;
create policy "admin_update_source_integration_configs" on public.source_integration_configs
  for update to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
drop policy if exists "admin_delete_source_integration_configs" on public.source_integration_configs;
create policy "admin_delete_source_integration_configs" on public.source_integration_configs
  for delete to authenticated using ((select private.is_active_admin()));

-- Policies: source_sync_runs
drop policy if exists "admin_select_source_sync_runs" on public.source_sync_runs;
create policy "admin_select_source_sync_runs" on public.source_sync_runs
  for select to authenticated using ((select private.is_active_admin()));
drop policy if exists "admin_insert_source_sync_runs" on public.source_sync_runs;
create policy "admin_insert_source_sync_runs" on public.source_sync_runs
  for insert to authenticated with check ((select private.is_active_admin()));
drop policy if exists "admin_update_source_sync_runs" on public.source_sync_runs;
create policy "admin_update_source_sync_runs" on public.source_sync_runs
  for update to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

-- Policies: source_ingested_items
drop policy if exists "admin_select_source_ingested_items" on public.source_ingested_items;
create policy "admin_select_source_ingested_items" on public.source_ingested_items
  for select to authenticated using ((select private.is_active_admin()));
drop policy if exists "admin_insert_source_ingested_items" on public.source_ingested_items;
create policy "admin_insert_source_ingested_items" on public.source_ingested_items
  for insert to authenticated with check ((select private.is_active_admin()));
drop policy if exists "admin_update_source_ingested_items" on public.source_ingested_items;
create policy "admin_update_source_ingested_items" on public.source_ingested_items
  for update to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
drop policy if exists "admin_delete_source_ingested_items" on public.source_ingested_items;
create policy "admin_delete_source_ingested_items" on public.source_ingested_items
  for delete to authenticated using ((select private.is_active_admin()));
