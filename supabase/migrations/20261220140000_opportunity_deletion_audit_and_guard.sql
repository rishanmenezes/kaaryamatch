-- =============================================================================
-- KaaryaMatch — Opportunity Deletion Audit Log & Super-Admin Draft-Only Guard
-- =============================================================================
-- Additive security hardening migration:
--   1. Creates append-only public.opportunity_deletion_audit so permanent
--      deletion of a draft opportunity preserves former title, slug, company,
--      status, requisition/external IDs, actor, reason, and timestamp even after
--      cascading child rows are removed.
--   2. Restricts permanent DELETE on public.opportunities strictly to active
--      AAL2 super_admin sessions AND status = 'draft'. Published, closing_soon,
--      closed, expired, and archived opportunities must use Close or Archive
--      instead of permanent deletion.
-- =============================================================================

begin;

create table if not exists public.opportunity_deletion_audit (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null,
  title text not null,
  slug text not null,
  company_id uuid,
  company_name text not null,
  former_status public.opportunity_status not null,
  external_job_ids text[] not null default '{}'::text[],
  reason text,
  deleted_by_admin_id uuid references public.admin_accounts(id) on delete set null,
  deleted_at timestamptz not null default now()
);

create index if not exists idx_opportunity_deletion_audit_deleted_at
  on public.opportunity_deletion_audit (deleted_at desc);
create index if not exists idx_opportunity_deletion_audit_admin
  on public.opportunity_deletion_audit (deleted_by_admin_id);

alter table public.opportunity_deletion_audit enable row level security;

revoke all on table public.opportunity_deletion_audit from public, anon, authenticated;
grant select, insert on table public.opportunity_deletion_audit to authenticated;
grant select, insert on table public.opportunity_deletion_audit to service_role;

drop policy if exists "admin_select_opportunity_deletion_audit" on public.opportunity_deletion_audit;
create policy "admin_select_opportunity_deletion_audit" on public.opportunity_deletion_audit
  for select to authenticated
  using ((select private.is_active_admin()));

drop policy if exists "super_admin_insert_opportunity_deletion_audit" on public.opportunity_deletion_audit;
create policy "super_admin_insert_opportunity_deletion_audit" on public.opportunity_deletion_audit
  for insert to authenticated
  with check (
    (select private.is_active_admin())
    and (select private.current_admin_role()) = 'super_admin'::public.admin_role
  );

-- Harden permanent DELETE on public.opportunities: super_admin + draft ONLY.
drop policy if exists "admin_delete_opportunities" on public.opportunities;
create policy "admin_delete_opportunities" on public.opportunities
  for delete to authenticated
  using (
    (select private.is_active_admin())
    and (select private.current_admin_role()) = 'super_admin'::public.admin_role
    and status = 'draft'::public.opportunity_status
  );

commit;
