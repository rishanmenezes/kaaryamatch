-- =============================================================================
-- India Job Radar — Milestone 2: Admin CMS Fields, Hardened RLS & Audit Controls
-- =============================================================================
-- Non-destructive additive migration building directly on
-- 20261219000000_initial_schema.sql.
--
-- IMPORTANT SUPABASE DASHBOARD SETTING:
--   Authentication -> Sign In / Providers -> Email ->
--   TURN OFF "Enable Sign Ups" (Allow new users to sign up).
--   Only pre-provisioned administrator accounts created by an operator and
--   listed in public.admin_accounts (is_active = true) may access the CMS.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Additive schema columns for rich Milestone 2 CMS workflows
-- -----------------------------------------------------------------------------

alter table public.companies
  add column if not exists logo_url text;

alter table public.opportunities
  add column if not exists accepted_branches text[],
  add column if not exists academic_requirements text,
  add column if not exists backlog_policy text,
  add column if not exists fixed_pay_inr integer check (fixed_pay_inr is null or fixed_pay_inr >= 0),
  add column if not exists variable_pay_inr integer check (variable_pay_inr is null or variable_pay_inr >= 0),
  add column if not exists original_posted_at timestamptz,
  add column if not exists needs_reverification boolean not null default false,
  add column if not exists verification_notes text,
  add column if not exists last_verified_by_admin_id uuid references public.admin_accounts(id) on delete set null;

alter table public.source_references
  add column if not exists source_posted_at timestamptz,
  add column if not exists notes text;

-- Indexes supporting verification queues and duplicate detection
create index if not exists idx_opportunities_needs_reverification
  on public.opportunities (needs_reverification, last_verified_at asc)
  where needs_reverification = true;

create index if not exists idx_opportunities_company_title_lower
  on public.opportunities (company_id, lower(title));

create index if not exists idx_source_references_external_job_id
  on public.source_references (lower(external_job_id))
  where external_job_id is not null;

create index if not exists idx_source_references_source_url
  on public.source_references (lower(source_url));

-- Ensure at most one primary source reference per canonical opportunity
create unique index if not exists idx_source_references_single_primary
  on public.source_references (opportunity_id)
  where is_primary = true;

-- -----------------------------------------------------------------------------
-- 2. updated_at maintenance trigger
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$ begin
  create trigger trg_companies_updated_at
    before update on public.companies
    for each row execute function public.set_updated_at();
exception when duplicate_object then null; end $$;

do $$ begin
  create trigger trg_opportunities_updated_at
    before update on public.opportunities
    for each row execute function public.set_updated_at();
exception when duplicate_object then null; end $$;

do $$ begin
  create trigger trg_job_sources_updated_at
    before update on public.job_sources
    for each row execute function public.set_updated_at();
exception when duplicate_object then null; end $$;

do $$ begin
  create trigger trg_hiring_events_updated_at
    before update on public.hiring_events
    for each row execute function public.set_updated_at();
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 3. Administrator authorization helpers (database-enforced allowlist)
-- -----------------------------------------------------------------------------
-- Runs SECURITY DEFINER with empty search_path so RLS policies can safely
-- consult public.admin_accounts without recursive policy evaluation or
-- search-path hijacking.

create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_accounts aa
    where aa.auth_user_id = (select auth.uid())
      and aa.is_active = true
  );
$$;

create or replace function public.current_admin_role()
returns public.admin_role
language sql
stable
security definer
set search_path = ''
as $$
  select aa.role
  from public.admin_accounts aa
  where aa.auth_user_id = (select auth.uid())
    and aa.is_active = true
  limit 1;
$$;

revoke all on function public.is_active_admin() from public;
grant execute on function public.is_active_admin() to authenticated;

revoke all on function public.current_admin_role() from public;
grant execute on function public.current_admin_role() to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Public non-sensitive status timeline RPC
-- -----------------------------------------------------------------------------
-- Exposes ONLY status transitions and timestamps for publicly visible
-- opportunities. Internal admin IDs and private moderation notes remain
-- locked down inside public.opportunity_status_history.

create or replace function public.get_public_status_timeline(p_opportunity_id uuid)
returns table (
  id uuid,
  opportunity_id uuid,
  from_status public.opportunity_status,
  to_status public.opportunity_status,
  changed_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    h.id,
    h.opportunity_id,
    h.from_status,
    h.to_status,
    h.changed_at
  from public.opportunity_status_history h
  inner join public.opportunities o on o.id = h.opportunity_id
  where h.opportunity_id = p_opportunity_id
    and o.status in ('published', 'closing_soon', 'closed')
    and h.to_status in ('published', 'closing_soon', 'closed')
  order by h.changed_at desc;
$$;

revoke all on function public.get_public_status_timeline(uuid) from public;
grant execute on function public.get_public_status_timeline(uuid) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. Tighten Milestone 1 public read policies (prevent draft metadata leakage)
-- -----------------------------------------------------------------------------

drop policy if exists "public_read_opportunity_locations" on public.opportunity_locations;
create policy "public_read_opportunity_locations" on public.opportunity_locations
  for select using (
    exists (
      select 1 from public.opportunities o
      where o.id = opportunity_id
        and o.status in ('published', 'closing_soon', 'closed')
    )
  );

drop policy if exists "public_read_opportunity_skills" on public.opportunity_skills;
create policy "public_read_opportunity_skills" on public.opportunity_skills
  for select using (
    exists (
      select 1 from public.opportunities o
      where o.id = opportunity_id
        and o.status in ('published', 'closing_soon', 'closed')
    )
  );

-- -----------------------------------------------------------------------------
-- 6. Administrator RLS policies across all CMS tables
-- -----------------------------------------------------------------------------
-- Authenticated NON-admin accounts fail public.is_active_admin() and receive
-- zero write privileges and zero access to drafts, audit logs, or admin tables.

-- admin_accounts: active admin can read own record; super_admin can read all.
-- Mutations to admin_accounts are intentionally restricted to SQL/service role
-- so no compromised curator session can escalate privileges.
drop policy if exists "admin_read_own_account" on public.admin_accounts;
create policy "admin_read_own_account" on public.admin_accounts
  for select to authenticated
  using (
    auth_user_id = (select auth.uid())
    or public.current_admin_role() = 'super_admin'
  );

-- locations
drop policy if exists "admin_manage_locations" on public.locations;
create policy "admin_manage_locations" on public.locations
  for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- categories
drop policy if exists "admin_manage_categories" on public.categories;
create policy "admin_manage_categories" on public.categories
  for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- skills
drop policy if exists "admin_manage_skills" on public.skills;
create policy "admin_manage_skills" on public.skills
  for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- job_sources (admins can view inactive sources too)
drop policy if exists "admin_manage_job_sources" on public.job_sources;
create policy "admin_manage_job_sources" on public.job_sources
  for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- companies & company_locations
drop policy if exists "admin_manage_companies" on public.companies;
create policy "admin_manage_companies" on public.companies
  for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "admin_manage_company_locations" on public.company_locations;
create policy "admin_manage_company_locations" on public.company_locations
  for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- opportunities & join tables (admins can read/create/edit drafts, closed, archived)
drop policy if exists "admin_manage_opportunities" on public.opportunities;
create policy "admin_manage_opportunities" on public.opportunities
  for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "admin_manage_opportunity_locations" on public.opportunity_locations;
create policy "admin_manage_opportunity_locations" on public.opportunity_locations
  for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "admin_manage_opportunity_skills" on public.opportunity_skills;
create policy "admin_manage_opportunity_skills" on public.opportunity_skills
  for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- source_references
drop policy if exists "admin_manage_source_references" on public.source_references;
create policy "admin_manage_source_references" on public.source_references
  for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- hiring_events
drop policy if exists "admin_manage_hiring_events" on public.hiring_events;
create policy "admin_manage_hiring_events" on public.hiring_events
  for all to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- opportunity_status_history (append-only audit trail for active admins)
drop policy if exists "admin_select_status_history" on public.opportunity_status_history;
create policy "admin_select_status_history" on public.opportunity_status_history
  for select to authenticated
  using (public.is_active_admin());

drop policy if exists "admin_insert_status_history" on public.opportunity_status_history;
create policy "admin_insert_status_history" on public.opportunity_status_history
  for insert to authenticated
  with check (public.is_active_admin());

-- Explicit defense-in-depth privilege grants (relies on RLS as primary barrier)
revoke insert, update, delete on public.companies, public.company_locations,
  public.opportunities, public.opportunity_locations, public.opportunity_skills,
  public.job_sources, public.source_references, public.hiring_events,
  public.locations, public.categories, public.skills,
  public.opportunity_status_history, public.admin_accounts
from anon;

revoke select on public.admin_accounts, public.opportunity_status_history from anon;
revoke update, delete on public.opportunity_status_history from authenticated;
revoke insert, update, delete on public.admin_accounts from authenticated;
