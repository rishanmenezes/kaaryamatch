-- =============================================================================
-- India Job Radar — Security & Performance Hardening Migration
-- =============================================================================
-- Fixes findings from Supabase Security & Performance Advisors:
--   1. Pins search_path = '' on public.set_updated_at().
--   2. Moves admin helper SECURITY DEFINER functions into unexposed `private`
--      schema so they are not exposed on /rest/v1/rpc/*, and revokes EXECUTE
--      from PUBLIC and anon.
--   3. Splits public read policies TO anon and admin policies cleanly by action
--      (SELECT / INSERT / UPDATE / DELETE) to eliminate overlapping permissive
--      policies for authenticated sessions.
--   4. Adds covering indexes on all 11 unindexed foreign keys.
-- =============================================================================

-- 1. Pin search_path on trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Move admin helper functions into non-exposed `private` schema
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_active_admin()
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

create or replace function private.current_admin_role()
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

revoke all on function private.is_active_admin() from public, anon;
grant execute on function private.is_active_admin() to authenticated;

revoke all on function private.current_admin_role() from public, anon;
grant execute on function private.current_admin_role() to authenticated;

-- 3. Update RLS policies to use private.* helpers and avoid overlapping SELECT policies

-- admin_accounts
drop policy if exists "admin_read_own_account" on public.admin_accounts;
create policy "admin_read_own_account" on public.admin_accounts
  for select to authenticated
  using (
    auth_user_id = (select auth.uid())
    or (select private.current_admin_role()) = 'super_admin'
  );

-- locations
drop policy if exists "public_read_locations" on public.locations;
drop policy if exists "admin_manage_locations" on public.locations;
create policy "public_read_locations" on public.locations
  for select to anon, authenticated using (true);
create policy "admin_insert_locations" on public.locations
  for insert to authenticated with check ((select private.is_active_admin()));
create policy "admin_update_locations" on public.locations
  for update to authenticated using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "admin_delete_locations" on public.locations
  for delete to authenticated using ((select private.is_active_admin()));

-- categories
drop policy if exists "public_read_categories" on public.categories;
drop policy if exists "admin_manage_categories" on public.categories;
create policy "public_read_categories" on public.categories
  for select to anon, authenticated using (true);
create policy "admin_insert_categories" on public.categories
  for insert to authenticated with check ((select private.is_active_admin()));
create policy "admin_update_categories" on public.categories
  for update to authenticated using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "admin_delete_categories" on public.categories
  for delete to authenticated using ((select private.is_active_admin()));

-- skills
drop policy if exists "public_read_skills" on public.skills;
drop policy if exists "admin_manage_skills" on public.skills;
create policy "public_read_skills" on public.skills
  for select to anon, authenticated using (true);
create policy "admin_insert_skills" on public.skills
  for insert to authenticated with check ((select private.is_active_admin()));
create policy "admin_update_skills" on public.skills
  for update to authenticated using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "admin_delete_skills" on public.skills
  for delete to authenticated using ((select private.is_active_admin()));

-- job_sources (admins see inactive sources too)
drop policy if exists "public_read_active_sources" on public.job_sources;
drop policy if exists "admin_manage_job_sources" on public.job_sources;
create policy "public_read_active_sources" on public.job_sources
  for select to anon using (is_active = true);
create policy "auth_read_job_sources" on public.job_sources
  for select to authenticated using (is_active = true or (select private.is_active_admin()));
create policy "admin_insert_job_sources" on public.job_sources
  for insert to authenticated with check ((select private.is_active_admin()));
create policy "admin_update_job_sources" on public.job_sources
  for update to authenticated using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "admin_delete_job_sources" on public.job_sources
  for delete to authenticated using ((select private.is_active_admin()));

-- companies
drop policy if exists "public_read_companies" on public.companies;
drop policy if exists "admin_manage_companies" on public.companies;
create policy "public_read_companies" on public.companies
  for select to anon, authenticated using (true);
create policy "admin_insert_companies" on public.companies
  for insert to authenticated with check ((select private.is_active_admin()));
create policy "admin_update_companies" on public.companies
  for update to authenticated using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "admin_delete_companies" on public.companies
  for delete to authenticated using ((select private.is_active_admin()));

-- company_locations
drop policy if exists "public_read_company_locations" on public.company_locations;
drop policy if exists "admin_manage_company_locations" on public.company_locations;
create policy "public_read_company_locations" on public.company_locations
  for select to anon, authenticated using (true);
create policy "admin_insert_company_locations" on public.company_locations
  for insert to authenticated with check ((select private.is_active_admin()));
create policy "admin_update_company_locations" on public.company_locations
  for update to authenticated using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "admin_delete_company_locations" on public.company_locations
  for delete to authenticated using ((select private.is_active_admin()));

-- opportunities
drop policy if exists "public_read_published_opportunities" on public.opportunities;
drop policy if exists "admin_manage_opportunities" on public.opportunities;
create policy "public_read_published_opportunities" on public.opportunities
  for select to anon using (status in ('published', 'closing_soon', 'closed'));
create policy "auth_read_opportunities" on public.opportunities
  for select to authenticated using (
    status in ('published', 'closing_soon', 'closed')
    or (select private.is_active_admin())
  );
create policy "admin_insert_opportunities" on public.opportunities
  for insert to authenticated with check ((select private.is_active_admin()));
create policy "admin_update_opportunities" on public.opportunities
  for update to authenticated using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "admin_delete_opportunities" on public.opportunities
  for delete to authenticated using ((select private.is_active_admin()));

-- opportunity_locations
drop policy if exists "public_read_opportunity_locations" on public.opportunity_locations;
drop policy if exists "admin_manage_opportunity_locations" on public.opportunity_locations;
create policy "public_read_opportunity_locations" on public.opportunity_locations
  for select to anon using (
    exists (
      select 1 from public.opportunities o
      where o.id = opportunity_id
        and o.status in ('published', 'closing_soon', 'closed')
    )
  );
create policy "auth_read_opportunity_locations" on public.opportunity_locations
  for select to authenticated using (
    (select private.is_active_admin())
    or exists (
      select 1 from public.opportunities o
      where o.id = opportunity_id
        and o.status in ('published', 'closing_soon', 'closed')
    )
  );
create policy "admin_insert_opportunity_locations" on public.opportunity_locations
  for insert to authenticated with check ((select private.is_active_admin()));
create policy "admin_update_opportunity_locations" on public.opportunity_locations
  for update to authenticated using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "admin_delete_opportunity_locations" on public.opportunity_locations
  for delete to authenticated using ((select private.is_active_admin()));

-- opportunity_skills
drop policy if exists "public_read_opportunity_skills" on public.opportunity_skills;
drop policy if exists "admin_manage_opportunity_skills" on public.opportunity_skills;
create policy "public_read_opportunity_skills" on public.opportunity_skills
  for select to anon using (
    exists (
      select 1 from public.opportunities o
      where o.id = opportunity_id
        and o.status in ('published', 'closing_soon', 'closed')
    )
  );
create policy "auth_read_opportunity_skills" on public.opportunity_skills
  for select to authenticated using (
    (select private.is_active_admin())
    or exists (
      select 1 from public.opportunities o
      where o.id = opportunity_id
        and o.status in ('published', 'closing_soon', 'closed')
    )
  );
create policy "admin_insert_opportunity_skills" on public.opportunity_skills
  for insert to authenticated with check ((select private.is_active_admin()));
create policy "admin_update_opportunity_skills" on public.opportunity_skills
  for update to authenticated using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "admin_delete_opportunity_skills" on public.opportunity_skills
  for delete to authenticated using ((select private.is_active_admin()));

-- source_references
drop policy if exists "public_read_source_references" on public.source_references;
drop policy if exists "admin_manage_source_references" on public.source_references;
create policy "public_read_source_references" on public.source_references
  for select to anon using (
    exists (
      select 1 from public.opportunities o
      where o.id = opportunity_id
        and o.status in ('published', 'closing_soon', 'closed')
    )
  );
create policy "auth_read_source_references" on public.source_references
  for select to authenticated using (
    (select private.is_active_admin())
    or exists (
      select 1 from public.opportunities o
      where o.id = opportunity_id
        and o.status in ('published', 'closing_soon', 'closed')
    )
  );
create policy "admin_insert_source_references" on public.source_references
  for insert to authenticated with check ((select private.is_active_admin()));
create policy "admin_update_source_references" on public.source_references
  for update to authenticated using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "admin_delete_source_references" on public.source_references
  for delete to authenticated using ((select private.is_active_admin()));

-- hiring_events
drop policy if exists "public_read_hiring_events" on public.hiring_events;
drop policy if exists "admin_manage_hiring_events" on public.hiring_events;
create policy "public_read_hiring_events" on public.hiring_events
  for select to anon, authenticated using (true);
create policy "admin_insert_hiring_events" on public.hiring_events
  for insert to authenticated with check ((select private.is_active_admin()));
create policy "admin_update_hiring_events" on public.hiring_events
  for update to authenticated using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "admin_delete_hiring_events" on public.hiring_events
  for delete to authenticated using ((select private.is_active_admin()));

-- opportunity_status_history (append-only for active admins)
drop policy if exists "admin_select_status_history" on public.opportunity_status_history;
drop policy if exists "admin_insert_status_history" on public.opportunity_status_history;
create policy "admin_select_status_history" on public.opportunity_status_history
  for select to authenticated using ((select private.is_active_admin()));
create policy "admin_insert_status_history" on public.opportunity_status_history
  for insert to authenticated with check ((select private.is_active_admin()));

-- Drop old public.* admin helper functions now that all policies use private.*
drop function if exists public.is_active_admin();
drop function if exists public.current_admin_role();

-- 4. Covering indexes on foreign keys flagged by Performance Advisor
create index if not exists idx_company_locations_location_id on public.company_locations (location_id);
create index if not exists idx_hiring_events_company_id on public.hiring_events (company_id);
create index if not exists idx_hiring_events_location_id on public.hiring_events (location_id);
create index if not exists idx_hiring_events_opportunity_id on public.hiring_events (opportunity_id);
create index if not exists idx_opportunities_category_id on public.opportunities (category_id);
create index if not exists idx_opportunities_last_verified_by_admin on public.opportunities (last_verified_by_admin_id);
create index if not exists idx_opportunity_locations_location_id on public.opportunity_locations (location_id);
create index if not exists idx_opportunity_skills_skill_id on public.opportunity_skills (skill_id);
create index if not exists idx_status_history_changed_by_admin on public.opportunity_status_history (changed_by_admin_id);
create index if not exists idx_status_history_opportunity_id on public.opportunity_status_history (opportunity_id);
create index if not exists idx_source_references_source_id on public.source_references (source_id);
