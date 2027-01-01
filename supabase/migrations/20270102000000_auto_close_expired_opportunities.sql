-- =============================================================================
-- KaaryaMatch — Automatic Deadline Closing via pg_cron
-- =============================================================================
-- Additive, idempotent migration:
--   1. Adds a partial index on open opportunities with non-null deadlines.
--   2. Creates private.close_expired_opportunities() (SECURITY DEFINER,
--      fixed search_path, restricted from PUBLIC/anon/authenticated) which
--      transitions published/closing_soon listings past application_deadline
--      to 'closed' and records an audit entry in opportunity_status_history.
--   3. Enables pg_cron and schedules the sweep every 15 minutes.
--   4. Executes one immediate sweep to close already-expired listings.
-- =============================================================================

create extension if not exists pg_cron;

create index if not exists idx_opportunities_open_deadline
  on public.opportunities (application_deadline)
  where status in ('published', 'closing_soon')
    and application_deadline is not null;

create or replace function private.close_expired_opportunities()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_closed_count integer := 0;
begin
  with targets as (
    select o.id, o.status as prev_status
    from public.opportunities as o
    where o.status in ('published'::public.opportunity_status, 'closing_soon'::public.opportunity_status)
      and o.application_deadline is not null
      and o.application_deadline <= now()
    for update skip locked
  ),
  closed_rows as (
    update public.opportunities as o
    set
      status = 'closed'::public.opportunity_status,
      updated_at = now()
    from targets as t
    where o.id = t.id
    returning o.id, t.prev_status
  )
  insert into public.opportunity_status_history (
    opportunity_id,
    from_status,
    to_status,
    reason,
    changed_by_admin_id,
    changed_at
  )
  select
    cr.id,
    cr.prev_status,
    'closed'::public.opportunity_status,
    'Automatically closed after application deadline passed',
    null,
    now()
  from closed_rows as cr;

  get diagnostics v_closed_count = row_count;
  return v_closed_count;
end;
$$;

revoke all on function private.close_expired_opportunities() from public, anon, authenticated;
grant execute on function private.close_expired_opportunities() to service_role;

do $$
declare
  v_job_id bigint;
begin
  select jobid
  into v_job_id
  from cron.job
  where jobname = 'auto-close-expired-opportunities';

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
end;
$$;

select cron.schedule(
  'auto-close-expired-opportunities',
  '*/15 * * * *',
  $$select private.close_expired_opportunities();$$
);

select private.close_expired_opportunities();
