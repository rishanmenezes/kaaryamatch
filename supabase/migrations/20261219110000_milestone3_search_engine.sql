-- =============================================================================
-- India Job Radar — Milestone 3: Unified Full-Text Search, Indexes & RPC
-- =============================================================================
-- Additive migration enabling true PostgreSQL server-side multi-source search,
-- weighted relevance ranking, advanced filtering, and single-query pagination
-- under the anonymous read-only RLS security model (SECURITY INVOKER).
-- =============================================================================

-- 1. Enable pg_trgm in the dedicated `extensions` schema (keeps `public` clean)
create extension if not exists pg_trgm with schema extensions;

-- 2. Weighted tsvector column spanning opportunity + relational metadata
alter table public.opportunities
  add column if not exists search_vector tsvector;

create or replace function private.compute_opportunity_search_vector(
  p_title text,
  p_summary text,
  p_description text[],
  p_responsibilities text[],
  p_education text[],
  p_accepted_branches text[],
  p_eligibility_notes text[],
  p_company_id uuid,
  p_category_id uuid,
  p_opportunity_id uuid
)
returns tsvector
language sql
stable
set search_path = ''
as $$
  select
    setweight(to_tsvector('english', coalesce(p_title, '')), 'A')
    || setweight(to_tsvector('english', coalesce((
      select c.name || ' ' || coalesce(c.industry, '')
      from public.companies c
      where c.id = p_company_id
    ), '')), 'B')
    || setweight(to_tsvector('english', coalesce((
      select cat.name
      from public.categories cat
      where cat.id = p_category_id
    ), '')), 'B')
    || setweight(to_tsvector('english', coalesce((
      select string_agg(s.name || ' ' || coalesce(s.domain, ''), ' ')
      from public.opportunity_skills os
      join public.skills s on s.id = os.skill_id
      where os.opportunity_id = p_opportunity_id
    ), '')), 'B')
    || setweight(to_tsvector('english', coalesce(p_summary, '')), 'C')
    || setweight(to_tsvector('english', coalesce((
      select string_agg(l.city || ' ' || l.state, ' ')
      from public.opportunity_locations ol
      join public.locations l on l.id = ol.location_id
      where ol.opportunity_id = p_opportunity_id
    ), '')), 'C')
    || setweight(to_tsvector('english', coalesce(array_to_string(p_education, ' '), '')), 'C')
    || setweight(to_tsvector('english', coalesce(array_to_string(p_accepted_branches, ' '), '')), 'C')
    || setweight(to_tsvector('english', coalesce(array_to_string(p_description, ' '), '')), 'D')
    || setweight(to_tsvector('english', coalesce(array_to_string(p_responsibilities, ' '), '')), 'D')
    || setweight(to_tsvector('english', coalesce(array_to_string(p_eligibility_notes, ' '), '')), 'D');
$$;

create or replace function private.refresh_opportunity_search_vector(p_opportunity_id uuid)
returns void
language sql
set search_path = ''
as $$
  update public.opportunities o
  set search_vector = private.compute_opportunity_search_vector(
    o.title,
    o.summary,
    o.description_paragraphs,
    o.responsibilities,
    o.education,
    o.accepted_branches,
    o.eligibility_notes,
    o.company_id,
    o.category_id,
    o.id
  )
  where o.id = p_opportunity_id;
$$;

create or replace function private.trg_opportunities_search_vector()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.search_vector := private.compute_opportunity_search_vector(
    new.title,
    new.summary,
    new.description_paragraphs,
    new.responsibilities,
    new.education,
    new.accepted_branches,
    new.eligibility_notes,
    new.company_id,
    new.category_id,
    new.id
  );
  return new;
end;
$$;

create or replace function private.trg_opp_child_refresh_search()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_opp_id uuid;
begin
  v_opp_id := case when tg_op = 'DELETE' then old.opportunity_id else new.opportunity_id end;
  perform private.refresh_opportunity_search_vector(v_opp_id);
  if tg_op = 'UPDATE' and old.opportunity_id is distinct from new.opportunity_id then
    perform private.refresh_opportunity_search_vector(old.opportunity_id);
  end if;
  return null;
end;
$$;

create or replace function private.trg_company_refresh_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.opportunities o
  set search_vector = private.compute_opportunity_search_vector(
    o.title, o.summary, o.description_paragraphs, o.responsibilities,
    o.education, o.accepted_branches, o.eligibility_notes,
    o.company_id, o.category_id, o.id
  )
  where o.company_id = new.id;
  return null;
end;
$$;

create or replace function private.trg_category_refresh_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.opportunities o
  set search_vector = private.compute_opportunity_search_vector(
    o.title, o.summary, o.description_paragraphs, o.responsibilities,
    o.education, o.accepted_branches, o.eligibility_notes,
    o.company_id, o.category_id, o.id
  )
  where o.category_id = new.id;
  return null;
end;
$$;

create or replace function private.trg_location_refresh_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.opportunities o
  set search_vector = private.compute_opportunity_search_vector(
    o.title, o.summary, o.description_paragraphs, o.responsibilities,
    o.education, o.accepted_branches, o.eligibility_notes,
    o.company_id, o.category_id, o.id
  )
  where exists (
    select 1 from public.opportunity_locations ol
    where ol.opportunity_id = o.id and ol.location_id = new.id
  );
  return null;
end;
$$;

create or replace function private.trg_skill_refresh_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.opportunities o
  set search_vector = private.compute_opportunity_search_vector(
    o.title, o.summary, o.description_paragraphs, o.responsibilities,
    o.education, o.accepted_branches, o.eligibility_notes,
    o.company_id, o.category_id, o.id
  )
  where exists (
    select 1 from public.opportunity_skills os
    where os.opportunity_id = o.id and os.skill_id = new.id
  );
  return null;
end;
$$;

drop trigger if exists trg_opportunities_search_vector on public.opportunities;
create trigger trg_opportunities_search_vector
  before insert or update of
    title, summary, description_paragraphs, responsibilities,
    education, accepted_branches, eligibility_notes, company_id, category_id
  on public.opportunities
  for each row execute function private.trg_opportunities_search_vector();

drop trigger if exists trg_opportunity_locations_refresh_search on public.opportunity_locations;
create trigger trg_opportunity_locations_refresh_search
  after insert or update or delete on public.opportunity_locations
  for each row execute function private.trg_opp_child_refresh_search();

drop trigger if exists trg_opportunity_skills_refresh_search on public.opportunity_skills;
create trigger trg_opportunity_skills_refresh_search
  after insert or update or delete on public.opportunity_skills
  for each row execute function private.trg_opp_child_refresh_search();

drop trigger if exists trg_companies_refresh_search on public.companies;
create trigger trg_companies_refresh_search
  after update of name, industry on public.companies
  for each row execute function private.trg_company_refresh_search();

drop trigger if exists trg_categories_refresh_search on public.categories;
create trigger trg_categories_refresh_search
  after update of name on public.categories
  for each row execute function private.trg_category_refresh_search();

drop trigger if exists trg_locations_refresh_search on public.locations;
create trigger trg_locations_refresh_search
  after update of city, state on public.locations
  for each row execute function private.trg_location_refresh_search();

drop trigger if exists trg_skills_refresh_search on public.skills;
create trigger trg_skills_refresh_search
  after update of name, domain on public.skills
  for each row execute function private.trg_skill_refresh_search();

-- Backfill any existing rows
update public.opportunities o
set search_vector = private.compute_opportunity_search_vector(
  o.title, o.summary, o.description_paragraphs, o.responsibilities,
  o.education, o.accepted_branches, o.eligibility_notes,
  o.company_id, o.category_id, o.id
);

-- 3. Search, Filter & Pagination Indexes
create index if not exists idx_opportunities_search_vector
  on public.opportunities using gin (search_vector);

create index if not exists idx_opportunities_title_trgm
  on public.opportunities using gin (lower(title) extensions.gin_trgm_ops);

create index if not exists idx_companies_name_trgm
  on public.companies using gin (lower(name) extensions.gin_trgm_ops);

create index if not exists idx_opportunities_public_recent
  on public.opportunities (first_discovered_at desc)
  where status in ('published', 'closing_soon', 'closed');

create index if not exists idx_opportunities_public_posted_at
  on public.opportunities ((coalesce(original_posted_at, first_discovered_at)) desc)
  where status in ('published', 'closing_soon', 'closed');

create index if not exists idx_opportunities_public_verified
  on public.opportunities (last_verified_at desc)
  where status in ('published', 'closing_soon', 'closed');

create index if not exists idx_opportunities_public_deadline
  on public.opportunities (application_deadline asc nulls last)
  where status in ('published', 'closing_soon', 'closed');

create index if not exists idx_opportunities_public_facets
  on public.opportunities (work_mode, experience_band, employment_type)
  where status in ('published', 'closing_soon', 'closed');

create index if not exists idx_opportunities_batches_gin
  on public.opportunities using gin (graduation_batches);

create index if not exists idx_opportunities_education_gin
  on public.opportunities using gin (education);

create index if not exists idx_opportunities_branches_gin
  on public.opportunities using gin (accepted_branches);

create index if not exists idx_locations_state_lower
  on public.locations (lower(state));

create index if not exists idx_source_references_opp_source
  on public.source_references (opportunity_id, source_id);

-- 4. SECURITY INVOKER Search & Filter RPC (strictly RLS-enforced)
create or replace function public.search_public_opportunities(
  p_q text default null,
  p_locations text[] default null,
  p_states text[] default null,
  p_sources text[] default null,
  p_employment_types text[] default null,
  p_experience text default null,
  p_work_modes text[] default null,
  p_compensation text default 'any',
  p_ctc_min_lpa numeric default null,
  p_ctc_max_lpa numeric default null,
  p_batches integer[] default null,
  p_education text[] default null,
  p_branches text[] default null,
  p_has_academic_criteria boolean default null,
  p_category text default null,
  p_posted_within text default null,
  p_sort text default 'recent',
  p_limit integer default 8,
  p_offset integer default 0
)
returns table (
  id uuid,
  total_count bigint,
  relevance_score real
)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      nullif(btrim(coalesce(p_q, '')), '') as q_raw,
      case
        when nullif(btrim(coalesce(p_q, '')), '') is not null
          then websearch_to_tsquery('english', btrim(p_q))
        else null::tsquery
      end as tsq,
      case
        when nullif(btrim(coalesce(p_q, '')), '') is not null
          then replace(replace(replace(lower(btrim(p_q)), '\', '\\'), '%', '\%'), '_', '\_')
        else null::text
      end as q_like,
      greatest(1, least(coalesce(p_limit, 8), 50)) as lim,
      greatest(0, coalesce(p_offset, 0)) as off,
      case p_posted_within
        when '24h' then now() - interval '24 hours'
        when '3d'  then now() - interval '3 days'
        when '7d'  then now() - interval '7 days'
        when '30d' then now() - interval '30 days'
        else null::timestamptz
      end as min_date
  ),
  base as (
    select
      o.id,
      o.first_discovered_at,
      coalesce(o.original_posted_at, o.first_discovered_at) as effective_posted_at,
      o.last_verified_at,
      o.application_deadline,
      case
        when o.compensation_kind in ('undisclosed', 'unpaid') then null::numeric
        when o.compensation_period = 'annual' then o.compensation_min::numeric
        when o.compensation_period = 'monthly' then (o.compensation_min::numeric * 12)
        else null::numeric
      end as annual_min,
      case
        when o.compensation_kind in ('undisclosed', 'unpaid') then null::numeric
        when o.compensation_period = 'annual' then o.compensation_max::numeric
        when o.compensation_period = 'monthly' then (o.compensation_max::numeric * 12)
        else null::numeric
      end as annual_max,
      case
        when prm.q_raw is null then 0::real
        else (
          coalesce(ts_rank_cd(o.search_vector, prm.tsq), 0) * 10.0
          + case
              when lower(o.title) = lower(prm.q_raw) then 8.0
              when lower(o.title) like prm.q_like || '%' escape '\' then 5.0
              when lower(o.title) like '%' || prm.q_like || '%' escape '\' then 3.0
              else 0.0
            end
          + case
              when lower(c.name) like '%' || prm.q_like || '%' escape '\' then 2.5
              else 0.0
            end
          + coalesce(extensions.similarity(lower(o.title), lower(prm.q_raw)), 0) * 2.0
        )::real
      end as score
    from public.opportunities o
    join public.companies c on c.id = o.company_id
    left join public.categories cat on cat.id = o.category_id
    cross join params prm
    where
      -- Explicit public visibility guard in addition to RLS
      o.status in ('published', 'closing_soon', 'closed')

      -- Full-text + exact/partial keyword + trigram search across all job fields
      and (
        prm.q_raw is null
        or (prm.tsq is not null and o.search_vector @@ prm.tsq)
        or lower(o.title) like '%' || prm.q_like || '%' escape '\'
        or lower(o.summary) like '%' || prm.q_like || '%' escape '\'
        or lower(c.name) like '%' || prm.q_like || '%' escape '\'
        or lower(coalesce(c.industry, '')) like '%' || prm.q_like || '%' escape '\'
        or lower(coalesce(cat.name, '')) like '%' || prm.q_like || '%' escape '\'
        or lower(coalesce(array_to_string(o.description_paragraphs, ' '), '')) like '%' || prm.q_like || '%' escape '\'
        or lower(coalesce(array_to_string(o.responsibilities, ' '), '')) like '%' || prm.q_like || '%' escape '\'
        or lower(coalesce(array_to_string(o.education, ' '), '')) like '%' || prm.q_like || '%' escape '\'
        or lower(coalesce(array_to_string(o.accepted_branches, ' '), '')) like '%' || prm.q_like || '%' escape '\'
        or exists (
          select 1
          from public.opportunity_skills os
          join public.skills s on s.id = os.skill_id
          where os.opportunity_id = o.id
            and (
              lower(s.name) like '%' || prm.q_like || '%' escape '\'
              or lower(coalesce(s.domain, '')) like '%' || prm.q_like || '%' escape '\'
            )
        )
        or exists (
          select 1
          from public.opportunity_locations ol
          join public.locations l on l.id = ol.location_id
          where ol.opportunity_id = o.id
            and (
              lower(l.city) like '%' || prm.q_like || '%' escape '\'
              or lower(l.state) like '%' || prm.q_like || '%' escape '\'
            )
        )
        or extensions.similarity(lower(o.title), lower(prm.q_raw)) > 0.30
        or extensions.similarity(lower(c.name), lower(prm.q_raw)) > 0.35
      )

      -- City location filter
      and (
        p_locations is null or array_length(p_locations, 1) is null
        or exists (
          select 1
          from public.opportunity_locations ol
          join public.locations l on l.id = ol.location_id
          where ol.opportunity_id = o.id
            and l.slug = any(p_locations)
        )
      )

      -- State / Remote-India filter
      and (
        p_states is null or array_length(p_states, 1) is null
        or exists (
          select 1
          from public.opportunity_locations ol
          join public.locations l on l.id = ol.location_id
          where ol.opportunity_id = o.id
            and (
              lower(l.state) = any(select lower(x) from unnest(p_states) as x)
              or (
                l.is_remote_proxy = true
                and 'pan-india' = any(select lower(x) from unnest(p_states) as x)
              )
            )
        )
      )

      -- Multi-source reference filter (matches ANY reference on canonical job)
      and (
        p_sources is null or array_length(p_sources, 1) is null
        or exists (
          select 1
          from public.source_references sr
          join public.job_sources js on js.id = sr.source_id
          where sr.opportunity_id = o.id
            and js.is_active = true
            and js.slug = any(p_sources)
        )
      )

      -- Employment type filter
      and (
        p_employment_types is null or array_length(p_employment_types, 1) is null
        or o.employment_type::text = any(p_employment_types)
      )

      -- Experience filter (covers internship, fresher, 0-1, 1-2, 0-2, 2-5, 5+, any)
      and (
        p_experience is null or btrim(p_experience) = ''
        or (p_experience = 'internship' and o.employment_type = 'internship')
        or (p_experience = 'fresher' and (o.experience_band = 'fresher' or coalesce(o.min_experience_years, 99) = 0))
        or (p_experience = 'entry_0_1' and (
          o.experience_band = 'fresher'
          or (o.min_experience_years is not null and o.min_experience_years <= 1 and coalesce(o.max_experience_years, o.min_experience_years) >= 0)
        ))
        or (p_experience = 'entry_1_2' and (
          o.experience_band = 'entry_0_2'
          or (o.min_experience_years is not null and o.min_experience_years <= 2 and coalesce(o.max_experience_years, 99) >= 1)
        ))
        or (p_experience = 'entry_0_2' and (
          o.experience_band in ('fresher', 'entry_0_2')
          or (o.min_experience_years is not null and o.min_experience_years <= 2)
        ))
        or (p_experience = 'mid_2_5' and (
          o.experience_band = 'mid_2_5'
          or (o.min_experience_years is not null and o.min_experience_years <= 5 and coalesce(o.max_experience_years, 99) >= 2)
        ))
        or (p_experience = 'senior_5_plus' and (
          o.experience_band = 'senior_5_plus'
          or coalesce(o.min_experience_years, -1) >= 5
          or coalesce(o.max_experience_years, -1) >= 5
        ))
        or (p_experience = 'any' and o.experience_band = 'any')
      )

      -- Work mode filter
      and (
        p_work_modes is null or array_length(p_work_modes, 1) is null
        or o.work_mode::text = any(p_work_modes)
      )

      -- Category filter
      and (
        p_category is null or btrim(p_category) = ''
        or cat.slug = p_category
      )

      -- Graduation batches filter
      and (
        p_batches is null or array_length(p_batches, 1) is null
        or o.graduation_batches && p_batches
      )

      -- Education / qualification filter (honors "Any Graduate" only when explicitly disclosed)
      and (
        p_education is null or array_length(p_education, 1) is null
        or (
          o.education is not null
          and exists (
            select 1
            from unnest(p_education) as sel
            where lower(array_to_string(o.education, ' ')) like '%' || lower(split_part(sel, ' ', 1)) || '%'
               or lower(array_to_string(o.education, ' ')) like '%any graduate%'
          )
        )
      )

      -- Accepted branches filter
      and (
        p_branches is null or array_length(p_branches, 1) is null
        or (
          o.accepted_branches is not null
          and exists (
            select 1
            from unnest(p_branches) as br
            where lower(array_to_string(o.accepted_branches, ' ')) like '%' || lower(br) || '%'
               or lower(array_to_string(o.accepted_branches, ' ')) like '%all branches%'
               or lower(array_to_string(o.accepted_branches, ' ')) like '%any branch%'
          )
        )
      )

      -- Academic eligibility filter (disclosed academic/backlog criteria)
      and (
        p_has_academic_criteria is distinct from true
        or (
          nullif(btrim(coalesce(o.academic_requirements, '')), '') is not null
          or nullif(btrim(coalesce(o.backlog_policy, '')), '') is not null
        )
      )

      -- Date window filter (original posted date when known, else discovered date)
      and (
        prm.min_date is null
        or coalesce(o.original_posted_at, o.first_discovered_at) >= prm.min_date
      )
  ),
  comp_filtered as (
    select
      b.*,
      coalesce(b.annual_min, b.annual_max) as eff_min,
      coalesce(b.annual_max, b.annual_min) as eff_max
    from base b
    join public.opportunities o on o.id = b.id
    where
      (
        coalesce(p_compensation, 'any') = 'any'
        or (p_compensation = 'disclosed_only' and o.compensation_kind <> 'undisclosed')
        or (p_compensation = 'undisclosed_only' and o.compensation_kind = 'undisclosed')
        or (
          p_compensation = 'paid_internship'
          and o.employment_type = 'internship'
          and o.compensation_kind = 'stipend_range'
          and coalesce(o.compensation_max, o.compensation_min, 0) > 0
        )
        or (
          p_compensation = 'monthly_salary'
          and o.compensation_period = 'monthly'
          and o.compensation_kind in ('salary_range', 'stipend_range', 'pay_scale')
        )
        or (p_compensation = 'under_4_lpa' and coalesce(b.annual_min, b.annual_max) is not null and coalesce(b.annual_min, b.annual_max) <= 400000)
        or (p_compensation = '4_to_8_lpa' and coalesce(b.annual_max, b.annual_min) is not null and coalesce(b.annual_max, b.annual_min) >= 400000 and coalesce(b.annual_min, b.annual_max) <= 800000)
        or (p_compensation = '8_to_15_lpa' and coalesce(b.annual_max, b.annual_min) is not null and coalesce(b.annual_max, b.annual_min) >= 800000 and coalesce(b.annual_min, b.annual_max) <= 1500000)
        or (p_compensation = 'above_15_lpa' and coalesce(b.annual_max, b.annual_min) is not null and coalesce(b.annual_max, b.annual_min) >= 1500000)
      )
      and (
        p_ctc_min_lpa is null
        or (coalesce(b.annual_max, b.annual_min) is not null and coalesce(b.annual_max, b.annual_min) >= p_ctc_min_lpa * 100000)
      )
      and (
        p_ctc_max_lpa is null
        or (coalesce(b.annual_min, b.annual_max) is not null and coalesce(b.annual_min, b.annual_max) <= p_ctc_max_lpa * 100000)
      )
  )
  select
    cf.id,
    count(*) over () as total_count,
    cf.score as relevance_score
  from comp_filtered cf
  cross join params prm
  order by
    case when p_sort = 'relevance' and prm.q_raw is not null then cf.score end desc nulls last,
    case when p_sort = 'compensation_high' then cf.eff_max end desc nulls last,
    case when p_sort = 'verified' then cf.last_verified_at end desc nulls last,
    case when p_sort = 'deadline' then cf.application_deadline end asc nulls last,
    cf.effective_posted_at desc,
    cf.last_verified_at desc
  limit (select lim from params)
  offset (select off from params);
$$;

grant execute on function public.search_public_opportunities(
  text, text[], text[], text[], text[], text, text[], text, numeric, numeric,
  integer[], text[], text[], boolean, text, text, text, integer, integer
) to anon, authenticated;
