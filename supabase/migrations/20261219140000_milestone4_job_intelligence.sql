-- =============================================================================
-- India Job Radar — Milestone 4: Job Intelligence & Source Curation Engine
-- =============================================================================
-- Additive migration adding private, admin-only (AAL2/MFA-enforced) curation
-- workflows without altering public candidate access or weakening existing RLS:
--   1. Source classification & data-rights governance columns on job_sources
--      + private append-only source_permission_reviews (holds internal notes).
--   2. Verification interval, due date, source update, correction flag, and
--      inaccessible-destination tracking on opportunities.
--   3. Private job_intake_records & extraction_runs (raw pasted JDs, AI/heuristic
--      structured outputs, evidence excerpts, manual confirmation flags).
--   4. Private job_import_batches & job_import_rows (CSV mapping, validation
--      errors, duplicate flags, draft/intake-only import tracking).
--   5. Private append-only duplicate_audit_events (auditable merge/attach/
--      keep-separate/unrelated decisions).
--
-- Security posture:
--   - All new tables revoke ALL privileges from PUBLIC and anon and enforce
--     active-admin + allowlist + AAL2 MFA via (select private.is_active_admin()).
--   - Raw intake descriptions, extraction evidence, import errors, and internal
--     source permission notes are NEVER exposed to anonymous or public clients.
--   - Append-only audit tables revoke UPDATE and DELETE from authenticated.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enums
-- -----------------------------------------------------------------------------

do $$ begin
  create type public.source_category as enum (
    'company_career_page',
    'greenhouse',
    'lever',
    'ashby',
    'smartrecruiters',
    'linkedin',
    'indeed',
    'glassdoor',
    'naukri',
    'apna',
    'foundit',
    'internshala',
    'government_recruitment',
    'other_permitted'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.source_redistribution_status as enum (
    'employer_authorized',
    'licensed_feed',
    'public_api_permitted',
    'manual_curation_permitted',
    'link_only_reference',
    'permission_required',
    'restricted_no_republication'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.intake_status as enum (
    'draft_intake',
    'extracted',
    'awaiting_review',
    'duplicate_flagged',
    'converted',
    'attached_source',
    'unrelated_confirmed',
    'archived'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.import_batch_status as enum (
    'previewed',
    'importing',
    'completed',
    'completed_with_errors',
    'failed'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.import_row_disposition as enum (
    'pending',
    'imported_intake',
    'imported_draft',
    'skipped_invalid',
    'skipped_duplicate',
    'attached_source'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.duplicate_decision_type as enum (
    'attach_source',
    'keep_separate',
    'mark_unrelated'
  );
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 2. Enhance job_sources (non-sensitive compliance classification only)
-- -----------------------------------------------------------------------------
-- Internal administrator notes remain strictly inside private
-- public.source_permission_reviews so nothing private can leak via public
-- SELECT policies on job_sources.

alter table public.job_sources
  add column if not exists source_category public.source_category not null default 'other_permitted',
  add column if not exists redistribution_status public.source_redistribution_status not null default 'permission_required',
  add column if not exists last_permissions_review_at timestamptz;

update public.job_sources
set
  source_category = case slug
    when 'company-career-page' then 'company_career_page'::public.source_category
    when 'official-govt-notice' then 'government_recruitment'::public.source_category
    when 'linkedin-manual' then 'linkedin'::public.source_category
    when 'indeed-manual' then 'indeed'::public.source_category
    when 'naukri-manual' then 'naukri'::public.source_category
    when 'glassdoor-manual' then 'glassdoor'::public.source_category
    when 'internshala-manual' then 'internshala'::public.source_category
    when 'foundit-manual' then 'foundit'::public.source_category
    when 'apna-manual' then 'apna'::public.source_category
    else source_category
  end,
  redistribution_status = case slug
    when 'company-career-page' then 'manual_curation_permitted'::public.source_redistribution_status
    when 'official-govt-notice' then 'manual_curation_permitted'::public.source_redistribution_status
    when 'linkedin-manual' then 'link_only_reference'::public.source_redistribution_status
    when 'indeed-manual' then 'link_only_reference'::public.source_redistribution_status
    when 'naukri-manual' then 'link_only_reference'::public.source_redistribution_status
    when 'glassdoor-manual' then 'link_only_reference'::public.source_redistribution_status
    when 'internshala-manual' then 'link_only_reference'::public.source_redistribution_status
    when 'foundit-manual' then 'link_only_reference'::public.source_redistribution_status
    when 'apna-manual' then 'link_only_reference'::public.source_redistribution_status
    else redistribution_status
  end
where slug in (
  'company-career-page',
  'official-govt-notice',
  'linkedin-manual',
  'indeed-manual',
  'naukri-manual',
  'glassdoor-manual',
  'internshala-manual',
  'foundit-manual',
  'apna-manual'
);

create index if not exists idx_job_sources_category_status
  on public.job_sources (source_category, redistribution_status);

-- -----------------------------------------------------------------------------
-- 3. Enhance opportunities for verification & freshness scheduling
-- -----------------------------------------------------------------------------

alter table public.opportunities
  add column if not exists verification_interval_days integer not null default 7
    check (verification_interval_days between 1 and 365),
  add column if not exists next_verification_due_at timestamptz,
  add column if not exists source_updated_at timestamptz,
  add column if not exists requires_correction boolean not null default false,
  add column if not exists destination_inaccessible boolean not null default false,
  add column if not exists destination_checked_at timestamptz;

update public.opportunities
set next_verification_due_at = last_verified_at + make_interval(days => verification_interval_days)
where next_verification_due_at is null
  and status in ('published', 'closing_soon');

create index if not exists idx_opportunities_verification_due
  on public.opportunities (next_verification_due_at asc)
  where status in ('published', 'closing_soon') and next_verification_due_at is not null;

create index if not exists idx_opportunities_requires_correction
  on public.opportunities (updated_at desc)
  where requires_correction = true;

create index if not exists idx_opportunities_destination_inaccessible
  on public.opportunities (destination_checked_at asc)
  where destination_inaccessible = true;

-- -----------------------------------------------------------------------------
-- 4. source_permission_reviews (private append-only governance & notes log)
-- -----------------------------------------------------------------------------

create table if not exists public.source_permission_reviews (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.job_sources(id) on delete cascade,
  source_category public.source_category not null,
  redistribution_status public.source_redistribution_status not null,
  terms_url_checked text check (terms_url_checked is null or terms_url_checked ~* '^https?://'),
  admin_notes text,
  reviewed_by_admin_id uuid references public.admin_accounts(id) on delete set null,
  reviewed_at timestamptz not null default now()
);

create index if not exists idx_source_permission_reviews_source_time
  on public.source_permission_reviews (source_id, reviewed_at desc);
create index if not exists idx_source_permission_reviews_admin
  on public.source_permission_reviews (reviewed_by_admin_id);

-- -----------------------------------------------------------------------------
-- 5. job_import_batches (private CSV import batch history)
-- -----------------------------------------------------------------------------

create table if not exists public.job_import_batches (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  file_size_bytes integer not null check (file_size_bytes >= 0),
  source_id uuid references public.job_sources(id) on delete set null,
  column_mapping jsonb not null default '{}'::jsonb,
  total_rows integer not null default 0 check (total_rows >= 0),
  valid_rows integer not null default 0 check (valid_rows >= 0),
  invalid_rows integer not null default 0 check (invalid_rows >= 0),
  duplicate_rows integer not null default 0 check (duplicate_rows >= 0),
  unknown_company_rows integer not null default 0 check (unknown_company_rows >= 0),
  imported_rows integer not null default 0 check (imported_rows >= 0),
  status public.import_batch_status not null default 'previewed',
  error_summary jsonb not null default '[]'::jsonb,
  created_by_admin_id uuid references public.admin_accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_job_import_batches_created_at
  on public.job_import_batches (created_at desc);
create index if not exists idx_job_import_batches_source
  on public.job_import_batches (source_id);
create index if not exists idx_job_import_batches_admin
  on public.job_import_batches (created_by_admin_id);

-- -----------------------------------------------------------------------------
-- 6. job_intake_records (private raw JD intake & review queue)
-- -----------------------------------------------------------------------------

create table if not exists public.job_intake_records (
  id uuid primary key default gen_random_uuid(),
  title text,
  company_id uuid references public.companies(id) on delete set null,
  proposed_company_name text,
  source_id uuid references public.job_sources(id) on delete set null,
  source_url text check (source_url is null or source_url ~* '^https?://'),
  official_application_url text check (official_application_url is null or official_application_url ~* '^https?://'),
  external_job_id text,
  employment_type public.employment_type,
  work_mode public.work_mode,
  location_text text,
  location_ids uuid[] not null default '{}'::uuid[],
  raw_description text not null default '',
  admin_notes text,
  intake_status public.intake_status not null default 'draft_intake',
  extracted_payload jsonb,
  evidence_map jsonb,
  confirmation_fields text[] not null default '{}'::text[],
  duplicate_matches jsonb not null default '[]'::jsonb,
  linked_opportunity_id uuid references public.opportunities(id) on delete set null,
  import_batch_id uuid references public.job_import_batches(id) on delete set null,
  created_by_admin_id uuid references public.admin_accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$ begin
  create trigger trg_job_intake_records_updated_at
    before update on public.job_intake_records
    for each row execute function public.set_updated_at();
exception when duplicate_object then null; end $$;

create index if not exists idx_job_intake_records_status_updated
  on public.job_intake_records (intake_status, updated_at desc);
create index if not exists idx_job_intake_records_created_at
  on public.job_intake_records (created_at desc);
create index if not exists idx_job_intake_records_company
  on public.job_intake_records (company_id);
create index if not exists idx_job_intake_records_source
  on public.job_intake_records (source_id);
create index if not exists idx_job_intake_records_linked_opp
  on public.job_intake_records (linked_opportunity_id);
create index if not exists idx_job_intake_records_import_batch
  on public.job_intake_records (import_batch_id);
create index if not exists idx_job_intake_records_admin
  on public.job_intake_records (created_by_admin_id);

-- -----------------------------------------------------------------------------
-- 7. extraction_runs (private append-only audit log of extraction attempts)
-- -----------------------------------------------------------------------------

create table if not exists public.extraction_runs (
  id uuid primary key default gen_random_uuid(),
  intake_record_id uuid references public.job_intake_records(id) on delete cascade,
  provider text not null,
  model text,
  mode text not null check (mode in ('ai', 'heuristic', 'none')),
  status text not null check (status in ('succeeded', 'failed', 'skipped')),
  input_char_count integer not null default 0 check (input_char_count >= 0),
  output_payload jsonb,
  evidence_map jsonb,
  confirmation_fields text[] not null default '{}'::text[],
  error_message text,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  created_by_admin_id uuid references public.admin_accounts(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_extraction_runs_intake_time
  on public.extraction_runs (intake_record_id, created_at desc);
create index if not exists idx_extraction_runs_admin
  on public.extraction_runs (created_by_admin_id);

-- -----------------------------------------------------------------------------
-- 8. job_import_rows (private per-row CSV validation & import outcomes)
-- -----------------------------------------------------------------------------

create table if not exists public.job_import_rows (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.job_import_batches(id) on delete cascade,
  row_number integer not null check (row_number >= 1),
  raw_data jsonb not null default '{}'::jsonb,
  mapped_data jsonb not null default '{}'::jsonb,
  validation_errors text[] not null default '{}'::text[],
  duplicate_matches jsonb not null default '[]'::jsonb,
  unknown_company boolean not null default false,
  disposition public.import_row_disposition not null default 'pending',
  intake_record_id uuid references public.job_intake_records(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (batch_id, row_number)
);

create index if not exists idx_job_import_rows_batch_disposition
  on public.job_import_rows (batch_id, disposition);
create index if not exists idx_job_import_rows_intake
  on public.job_import_rows (intake_record_id);
create index if not exists idx_job_import_rows_opportunity
  on public.job_import_rows (opportunity_id);

-- -----------------------------------------------------------------------------
-- 9. duplicate_audit_events (private append-only duplicate resolution log)
-- -----------------------------------------------------------------------------

create table if not exists public.duplicate_audit_events (
  id uuid primary key default gen_random_uuid(),
  intake_record_id uuid references public.job_intake_records(id) on delete set null,
  import_row_id uuid references public.job_import_rows(id) on delete set null,
  target_opportunity_id uuid references public.opportunities(id) on delete set null,
  source_reference_id uuid references public.source_references(id) on delete set null,
  decision public.duplicate_decision_type not null,
  reason text,
  decided_by_admin_id uuid references public.admin_accounts(id) on delete set null,
  decided_at timestamptz not null default now()
);

create index if not exists idx_duplicate_audit_target_opp
  on public.duplicate_audit_events (target_opportunity_id);
create index if not exists idx_duplicate_audit_intake
  on public.duplicate_audit_events (intake_record_id);
create index if not exists idx_duplicate_audit_import_row
  on public.duplicate_audit_events (import_row_id);
create index if not exists idx_duplicate_audit_source_ref
  on public.duplicate_audit_events (source_reference_id);
create index if not exists idx_duplicate_audit_admin
  on public.duplicate_audit_events (decided_by_admin_id);
create index if not exists idx_duplicate_audit_decided_at
  on public.duplicate_audit_events (decided_at desc);

-- -----------------------------------------------------------------------------
-- 10. Row Level Security & Privilege Hardening (AAL2/MFA enforced)
-- -----------------------------------------------------------------------------

alter table public.source_permission_reviews enable row level security;
alter table public.job_import_batches enable row level security;
alter table public.job_intake_records enable row level security;
alter table public.extraction_runs enable row level security;
alter table public.job_import_rows enable row level security;
alter table public.duplicate_audit_events enable row level security;

revoke all on table
  public.source_permission_reviews,
  public.job_import_batches,
  public.job_intake_records,
  public.extraction_runs,
  public.job_import_rows,
  public.duplicate_audit_events
from public, anon;

-- Append-only audit logs: SELECT + INSERT only for authenticated admins
revoke all on table
  public.source_permission_reviews,
  public.extraction_runs,
  public.duplicate_audit_events
from authenticated;

grant select, insert on table
  public.source_permission_reviews,
  public.extraction_runs,
  public.duplicate_audit_events
to authenticated;

-- Mutable private workflow tables: SELECT/INSERT/UPDATE/DELETE for authenticated admins
grant select, insert, update, delete on table
  public.job_import_batches,
  public.job_intake_records,
  public.job_import_rows
to authenticated;

-- source_permission_reviews
drop policy if exists "admin_select_source_permission_reviews" on public.source_permission_reviews;
create policy "admin_select_source_permission_reviews" on public.source_permission_reviews
  for select to authenticated using ((select private.is_active_admin()));
drop policy if exists "admin_insert_source_permission_reviews" on public.source_permission_reviews;
create policy "admin_insert_source_permission_reviews" on public.source_permission_reviews
  for insert to authenticated with check ((select private.is_active_admin()));

-- job_import_batches
drop policy if exists "admin_select_job_import_batches" on public.job_import_batches;
create policy "admin_select_job_import_batches" on public.job_import_batches
  for select to authenticated using ((select private.is_active_admin()));
drop policy if exists "admin_insert_job_import_batches" on public.job_import_batches;
create policy "admin_insert_job_import_batches" on public.job_import_batches
  for insert to authenticated with check ((select private.is_active_admin()));
drop policy if exists "admin_update_job_import_batches" on public.job_import_batches;
create policy "admin_update_job_import_batches" on public.job_import_batches
  for update to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
drop policy if exists "admin_delete_job_import_batches" on public.job_import_batches;
create policy "admin_delete_job_import_batches" on public.job_import_batches
  for delete to authenticated using ((select private.is_active_admin()));

-- job_intake_records
drop policy if exists "admin_select_job_intake_records" on public.job_intake_records;
create policy "admin_select_job_intake_records" on public.job_intake_records
  for select to authenticated using ((select private.is_active_admin()));
drop policy if exists "admin_insert_job_intake_records" on public.job_intake_records;
create policy "admin_insert_job_intake_records" on public.job_intake_records
  for insert to authenticated with check ((select private.is_active_admin()));
drop policy if exists "admin_update_job_intake_records" on public.job_intake_records;
create policy "admin_update_job_intake_records" on public.job_intake_records
  for update to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
drop policy if exists "admin_delete_job_intake_records" on public.job_intake_records;
create policy "admin_delete_job_intake_records" on public.job_intake_records
  for delete to authenticated using ((select private.is_active_admin()));

-- extraction_runs
drop policy if exists "admin_select_extraction_runs" on public.extraction_runs;
create policy "admin_select_extraction_runs" on public.extraction_runs
  for select to authenticated using ((select private.is_active_admin()));
drop policy if exists "admin_insert_extraction_runs" on public.extraction_runs;
create policy "admin_insert_extraction_runs" on public.extraction_runs
  for insert to authenticated with check ((select private.is_active_admin()));

-- job_import_rows
drop policy if exists "admin_select_job_import_rows" on public.job_import_rows;
create policy "admin_select_job_import_rows" on public.job_import_rows
  for select to authenticated using ((select private.is_active_admin()));
drop policy if exists "admin_insert_job_import_rows" on public.job_import_rows;
create policy "admin_insert_job_import_rows" on public.job_import_rows
  for insert to authenticated with check ((select private.is_active_admin()));
drop policy if exists "admin_update_job_import_rows" on public.job_import_rows;
create policy "admin_update_job_import_rows" on public.job_import_rows
  for update to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
drop policy if exists "admin_delete_job_import_rows" on public.job_import_rows;
create policy "admin_delete_job_import_rows" on public.job_import_rows
  for delete to authenticated using ((select private.is_active_admin()));

-- duplicate_audit_events
drop policy if exists "admin_select_duplicate_audit_events" on public.duplicate_audit_events;
create policy "admin_select_duplicate_audit_events" on public.duplicate_audit_events
  for select to authenticated using ((select private.is_active_admin()));
drop policy if exists "admin_insert_duplicate_audit_events" on public.duplicate_audit_events;
create policy "admin_insert_duplicate_audit_events" on public.duplicate_audit_events
  for insert to authenticated with check ((select private.is_active_admin()));
