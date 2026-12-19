-- =============================================================================
-- India Job Radar — Enforce MFA (AAL2) for Administrators in PostgreSQL RLS
-- =============================================================================
-- Additive security migration enforcing public.admin_accounts.mfa_required at
-- the database layer, not just in application code.
--
-- Behavior:
--   - When aa.mfa_required = true, private.is_active_admin() returns true and
--     private.current_admin_role() returns the admin's role ONLY when the
--     verified Supabase Auth JWT carries `aal = 'aal2'`.
--   - An authenticated AAL1 session for an admin with mfa_required = true can
--     still read ONLY its own public.admin_accounts row (via
--     `admin_read_own_account`) so the app can check `is_active` and
--     `mfa_required` and redirect safely to /admin/mfa.
--   - Every CMS table write, draft opportunity read, inactive job source read,
--     audit history read/insert, and super_admin listing of all admin accounts
--     remains strictly denied at AAL1.
--   - public.admin_accounts remains read-only to authenticated users (INSERT,
--     UPDATE, DELETE revoked), so admins cannot flip mfa_required = false.
-- =============================================================================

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
      and (
        aa.mfa_required = false
        or coalesce((select auth.jwt()->>'aal'), 'aal1') = 'aal2'
      )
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
    and (
      aa.mfa_required = false
      or coalesce((select auth.jwt()->>'aal'), 'aal1') = 'aal2'
    )
  limit 1;
$$;

revoke all on function private.is_active_admin() from public, anon;
grant execute on function private.is_active_admin() to authenticated;

revoke all on function private.current_admin_role() from public, anon;
grant execute on function private.current_admin_role() to authenticated;
