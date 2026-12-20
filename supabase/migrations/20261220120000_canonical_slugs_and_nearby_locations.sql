-- =============================================================================
-- KaaryaMatch — Canonical Permanent Slugs & Nearby Opportunity Locations
-- =============================================================================
-- Strictly additive migration. Does NOT drop, reset, or weaken any existing
-- tables, auth/MFA/AAL2 controls, or RLS policies.
--
-- Adds:
--   1. `public.opportunities.slug_locked_at` + canonical slug trigger:
--      - Derives readable slug ending with the first 8 hex chars of immutable
--        opportunity `id` (e.g. `software-engineer-acme-a1b2c3d4`).
--      - Locks `slug` permanently once an opportunity is ever published so
--        editing title/company never breaks shared URLs.
--      - Safely backfills any existing rows lacking the immutable ID suffix.
--   2. `private.opportunity_coordinates`:
--      - Protected workplace coordinate store (NO public/anon read access).
--      - B-tree index on (latitude, longitude) for bounding-box pre-filtering.
--   3. `private.geocoding_cache` & `private.geocoding_rate_limit`:
--      - Application-wide cache and strict >=1 req/sec Nominatim limiter.
--   4. Narrow RLS-safe RPCs:
--      - `public.search_nearby_opportunities(...)` (SECURITY DEFINER, returns
--        ONLY rounded approximate distance + match classification for public
--        opportunities — never raw lat/lon!).
--      - `public.admin_get_opportunity_location(...)`,
--        `public.admin_upsert_opportunity_location(...)`,
--        `public.admin_clear_opportunity_location(...)` (AAL2 admin only).
--      - `public.geocode_cache_lookup(...)`, `public.geocode_cache_upsert(...)`,
--        `public.acquire_geocode_slot(...)` (service_role only).
-- =============================================================================

begin;

-- Ensure private schema usage exists for authenticated & service_role (never anon/public)
grant usage on schema private to authenticated, service_role;

-- 1. Canonical immutable slug tracking
alter table public.opportunities
  add column if not exists slug_locked_at timestamptz;

create or replace function private.slugify_segment(p_input text, p_max_len integer default 56)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_clean text;
begin
  v_clean := lower(trim(coalesce(p_input, '')));
  v_clean := regexp_replace(v_clean, '[^a-z0-9]+', '-', 'g');
  v_clean := regexp_replace(v_clean, '^-+|-+$', '', 'g');
  if length(v_clean) > p_max_len then
    v_clean := left(v_clean, p_max_len);
    v_clean := regexp_replace(v_clean, '-+$', '', 'g');
  end if;
  return v_clean;
end;
$$;

create or replace function private.build_canonical_opportunity_slug(
  p_id uuid,
  p_title text,
  p_company_id uuid
)
returns text
language sql
stable
set search_path = ''
as $$
  select
    case
      when coalesce(private.slugify_segment(p_title, 56), '') = '' then 'opportunity'
      else private.slugify_segment(p_title, 56)
    end
    || coalesce(
      nullif('-' || private.slugify_segment(
        (select c.name from public.companies c where c.id = p_company_id),
        28
      ), '-'),
      ''
    )
    || '-'
    || left(replace(p_id::text, '-', ''), 8);
$$;

create or replace function private.enforce_opportunity_canonical_slug()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_suffix text;
  v_base text;
begin
  if new.id is null then
    new.id := gen_random_uuid();
  end if;

  v_suffix := left(replace(new.id::text, '-', ''), 8);

  if tg_op = 'UPDATE' then
    -- Once publicly published (slug_locked_at set), canonical slug is immutable.
    if old.slug_locked_at is not null then
      new.slug := old.slug;
      new.slug_locked_at := old.slug_locked_at;
      return new;
    end if;

    -- Transitioning into any publicly readable state for the first time: ensure suffix and lock.
    if new.status in ('published', 'closing_soon', 'closed') then
      if coalesce(new.slug, '') = '' or right(new.slug, 9) <> ('-' || v_suffix) then
        v_base := private.slugify_segment(coalesce(nullif(new.slug, ''), new.title), 72);
        if v_base = '' then
          new.slug := private.build_canonical_opportunity_slug(new.id, new.title, new.company_id);
        else
          new.slug := v_base || '-' || v_suffix;
        end if;
      end if;
      new.slug_locked_at := coalesce(new.slug_locked_at, now());
      return new;
    end if;

    -- Draft updates before first publication keep immutable suffix.
    if coalesce(new.slug, '') = '' or right(new.slug, 9) <> ('-' || v_suffix) then
      v_base := private.slugify_segment(coalesce(nullif(new.slug, ''), new.title), 72);
      if v_base = '' then
        new.slug := private.build_canonical_opportunity_slug(new.id, new.title, new.company_id);
      else
        new.slug := v_base || '-' || v_suffix;
      end if;
    end if;
    return new;
  end if;

  -- INSERT path
  if coalesce(new.slug, '') = '' or right(new.slug, 9) <> ('-' || v_suffix) then
    if coalesce(new.slug, '') <> '' then
      v_base := private.slugify_segment(new.slug, 72);
      new.slug := case
        when v_base = '' then private.build_canonical_opportunity_slug(new.id, new.title, new.company_id)
        else v_base || '-' || v_suffix
      end;
    else
      new.slug := private.build_canonical_opportunity_slug(new.id, new.title, new.company_id);
    end if;
  end if;

  if new.status in ('published', 'closing_soon', 'closed', 'expired', 'archived') then
    new.slug_locked_at := coalesce(new.slug_locked_at, now());
  end if;

  return new;
end;
$$;

drop trigger if exists trg_opportunities_canonical_slug on public.opportunities;
create trigger trg_opportunities_canonical_slug
  before insert or update on public.opportunities
  for each row execute function private.enforce_opportunity_canonical_slug();

-- Safe backfill for any existing rows (guards against punctuation-only slugs)
update public.opportunities o
set
  slug = case
    when right(o.slug, 9) = '-' || left(replace(o.id::text, '-', ''), 8) then o.slug
    else coalesce(nullif(private.slugify_segment(o.slug, 72), ''), 'opportunity')
      || '-' || left(replace(o.id::text, '-', ''), 8)
  end,
  slug_locked_at = case
    when o.status in ('published', 'closing_soon', 'closed', 'expired', 'archived')
      then coalesce(o.slug_locked_at, o.first_discovered_at, now())
    else o.slug_locked_at
  end
where o.slug_locked_at is null
   or right(o.slug, 9) <> '-' || left(replace(o.id::text, '-', ''), 8);

-- 2. Protected workplace coordinate store (NOT publicly readable)
create table if not exists private.opportunity_coordinates (
  opportunity_id uuid primary key references public.opportunities(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  precision_level text not null check (precision_level in ('exact_workplace', 'locality', 'city_center', 'postal_code')),
  display_label text not null check (char_length(btrim(display_label)) between 2 and 240),
  geocoding_source text not null check (char_length(btrim(geocoding_source)) between 2 and 80),
  geocoded_at timestamptz not null default now(),
  updated_by_admin_id uuid references public.admin_accounts(id) on delete set null
);

create index if not exists idx_opportunity_coordinates_lat_lon
  on private.opportunity_coordinates (latitude, longitude);

alter table private.opportunity_coordinates enable row level security;

revoke all on table private.opportunity_coordinates from public, anon, authenticated;

-- 3. Application-wide geocoding cache & rate-limit slot (service_role only)
create table if not exists private.geocoding_cache (
  query_key text primary key check (char_length(query_key) between 2 and 200),
  found boolean not null default true,
  latitude double precision check (latitude is null or (latitude between -90 and 90)),
  longitude double precision check (longitude is null or (longitude between -180 and 180)),
  display_label text,
  precision_level text check (precision_level is null or precision_level in ('exact_workplace', 'locality', 'city_center', 'postal_code')),
  source text not null default 'nominatim_osm',
  cached_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists private.geocoding_rate_limit (
  provider text primary key,
  next_allowed_at timestamptz not null default now()
);

alter table private.geocoding_cache enable row level security;
alter table private.geocoding_rate_limit enable row level security;

revoke all on table private.geocoding_cache from public, anon, authenticated;
revoke all on table private.geocoding_rate_limit from public, anon, authenticated;

grant select, insert, update, delete on table private.opportunity_coordinates to service_role;
grant select, insert, update, delete on table private.geocoding_cache to service_role;
grant select, insert, update, delete on table private.geocoding_rate_limit to service_role;

-- 4. Grant private trigger helpers to authenticated/service_role (keeps schema private)
revoke all on function private.slugify_segment(text, integer) from public, anon;
revoke all on function private.build_canonical_opportunity_slug(uuid, text, uuid) from public, anon;
revoke all on function private.enforce_opportunity_canonical_slug() from public, anon;
grant execute on function private.slugify_segment(text, integer) to authenticated, service_role;
grant execute on function private.build_canonical_opportunity_slug(uuid, text, uuid) to authenticated, service_role;
grant execute on function private.enforce_opportunity_canonical_slug() to authenticated, service_role;

-- 5. Admin RPCs for reading/writing protected workplace coordinates (AAL2 enforced)
create or replace function public.admin_get_opportunity_location(p_opportunity_id uuid)
returns table (
  opportunity_id uuid,
  latitude double precision,
  longitude double precision,
  precision_level text,
  display_label text,
  geocoding_source text,
  geocoded_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_active_admin() then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  return query
  select
    oc.opportunity_id,
    oc.latitude,
    oc.longitude,
    oc.precision_level,
    oc.display_label,
    oc.geocoding_source,
    oc.geocoded_at
  from private.opportunity_coordinates oc
  where oc.opportunity_id = p_opportunity_id;
end;
$$;

create or replace function public.admin_upsert_opportunity_location(
  p_opportunity_id uuid,
  p_latitude double precision,
  p_longitude double precision,
  p_precision_level text,
  p_display_label text,
  p_geocoding_source text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
begin
  if not private.is_active_admin() or private.current_admin_role() not in ('super_admin', 'curator') then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  if p_latitude is null or p_longitude is null
     or not (p_latitude between -90 and 90)
     or not (p_longitude between -180 and 180) then
    raise exception 'Coordinates out of range' using errcode = '22003';
  end if;

  select aa.id into v_admin_id
  from public.admin_accounts aa
  where aa.auth_user_id = (select auth.uid())
  limit 1;

  insert into private.opportunity_coordinates (
    opportunity_id, latitude, longitude, precision_level,
    display_label, geocoding_source, geocoded_at, updated_by_admin_id
  )
  values (
    p_opportunity_id,
    p_latitude,
    p_longitude,
    p_precision_level,
    btrim(p_display_label),
    btrim(p_geocoding_source),
    now(),
    v_admin_id
  )
  on conflict (opportunity_id) do update set
    latitude = excluded.latitude,
    longitude = excluded.longitude,
    precision_level = excluded.precision_level,
    display_label = excluded.display_label,
    geocoding_source = excluded.geocoding_source,
    geocoded_at = now(),
    updated_by_admin_id = v_admin_id;
end;
$$;

create or replace function public.admin_clear_opportunity_location(p_opportunity_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active_admin() or private.current_admin_role() not in ('super_admin', 'curator') then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  delete from private.opportunity_coordinates
  where opportunity_id = p_opportunity_id;
end;
$$;

revoke all on function public.admin_get_opportunity_location(uuid) from public, anon;
revoke all on function public.admin_upsert_opportunity_location(uuid, double precision, double precision, text, text, text) from public, anon;
revoke all on function public.admin_clear_opportunity_location(uuid) from public, anon;

grant execute on function public.admin_get_opportunity_location(uuid) to authenticated;
grant execute on function public.admin_upsert_opportunity_location(uuid, double precision, double precision, text, text, text) to authenticated;
grant execute on function public.admin_clear_opportunity_location(uuid) to authenticated;

-- 6. Server-only global Nominatim rate-limit & cache RPCs (service_role only)
create or replace function public.acquire_geocode_slot(
  p_provider text,
  p_min_interval_ms integer default 1100
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_next timestamptz;
begin
  insert into private.geocoding_rate_limit (provider, next_allowed_at)
  values (p_provider, v_now)
  on conflict (provider) do nothing;

  select next_allowed_at into v_next
  from private.geocoding_rate_limit
  where provider = p_provider
  for update;

  if v_now >= v_next then
    update private.geocoding_rate_limit
    set next_allowed_at = v_now + (greatest(1000, coalesce(p_min_interval_ms, 1100)) || ' milliseconds')::interval
    where provider = p_provider;
    return true;
  end if;

  return false;
end;
$$;

create or replace function public.geocode_cache_lookup(p_query_key text)
returns table (
  found boolean,
  latitude double precision,
  longitude double precision,
  display_label text,
  precision_level text,
  source text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.found,
    c.latitude,
    c.longitude,
    c.display_label,
    c.precision_level,
    c.source
  from private.geocoding_cache c
  where c.query_key = p_query_key
    and c.expires_at > now()
  limit 1;
$$;

create or replace function public.geocode_cache_upsert(
  p_query_key text,
  p_found boolean,
  p_latitude double precision,
  p_longitude double precision,
  p_display_label text,
  p_precision_level text,
  p_source text,
  p_ttl_seconds integer default 2592000
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.geocoding_cache (
    query_key, found, latitude, longitude, display_label,
    precision_level, source, cached_at, expires_at
  )
  values (
    p_query_key, p_found, p_latitude, p_longitude, p_display_label,
    p_precision_level, p_source, now(),
    now() + (greatest(60, coalesce(p_ttl_seconds, 2592000)) || ' seconds')::interval
  )
  on conflict (query_key) do update set
    found = excluded.found,
    latitude = excluded.latitude,
    longitude = excluded.longitude,
    display_label = excluded.display_label,
    precision_level = excluded.precision_level,
    source = excluded.source,
    cached_at = now(),
    expires_at = excluded.expires_at;
$$;

revoke all on function public.acquire_geocode_slot(text, integer) from public, anon, authenticated;
revoke all on function public.geocode_cache_lookup(text) from public, anon, authenticated;
revoke all on function public.geocode_cache_upsert(text, boolean, double precision, double precision, text, text, text, integer) from public, anon, authenticated;

grant execute on function public.acquire_geocode_slot(text, integer) to service_role;
grant execute on function public.geocode_cache_lookup(text) to service_role;
grant execute on function public.geocode_cache_upsert(text, boolean, double precision, double precision, text, text, text, integer) to service_role;

-- 7. Public Nearby Search RPC (SECURITY DEFINER, strictly read-only, NO raw lat/lon returned)
create or replace function public.search_nearby_opportunities(
  p_lat double precision,
  p_lon double precision,
  p_radius_km double precision default 25,
  p_q text default null,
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
  p_sort text default 'distance',
  p_limit integer default 8,
  p_offset integer default 0,
  p_remote_limit integer default 12
)
returns table (
  id uuid,
  match_group text,
  distance_km numeric,
  distance_precision text,
  total_nearby bigint,
  total_remote bigint,
  missing_coords_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with raw_guard as (
    select
      coalesce(p_lat between -90 and 90 and p_lon between -180 and 180, false) as coords_valid,
      case
        when p_radius_km between 1 and 250 then p_radius_km
        when p_radius_km < 1 then 1::double precision
        when p_radius_km > 250 and p_radius_km < 'Infinity'::double precision then 250::double precision
        else 25::double precision
      end as rad_km
  ),
  params as (
    select
      g.coords_valid,
      g.rad_km,
      case when g.coords_valid then greatest(-90::double precision, p_lat - (g.rad_km / 111.045)) end as lat_min,
      case when g.coords_valid then least(90::double precision, p_lat + (g.rad_km / 111.045)) end as lat_max,
      case when g.coords_valid then p_lon - (g.rad_km / (111.045 * greatest(0.01::double precision, cos(radians(p_lat))))) end as lon_min,
      case when g.coords_valid then p_lon + (g.rad_km / (111.045 * greatest(0.01::double precision, cos(radians(p_lat))))) end as lon_max,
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
      least(greatest(0, coalesce(p_offset, 0)), 10000) as off,
      greatest(1, least(coalesce(p_remote_limit, 12), 50)) as r_lim,
      case p_posted_within
        when '24h' then now() - interval '24 hours'
        when '3d'  then now() - interval '3 days'
        when '7d'  then now() - interval '7 days'
        when '30d' then now() - interval '30 days'
        else null::timestamptz
      end as min_date
    from raw_guard g
  ),
  filtered as (
    select
      o.id,
      o.work_mode,
      o.first_discovered_at,
      coalesce(o.original_posted_at, o.first_discovered_at) as effective_posted_at,
      o.last_verified_at,
      o.application_deadline,
      case
        when o.compensation_kind in ('undisclosed', 'unpaid') then null::numeric
        when o.compensation_period = 'annual' then o.compensation_max::numeric
        when o.compensation_period = 'monthly' then (o.compensation_max::numeric * 12)
        when o.compensation_period = 'hourly' then (o.compensation_max::numeric * 2080)
        else null::numeric
      end as annual_max,
      case
        when o.compensation_kind in ('undisclosed', 'unpaid') then null::numeric
        when o.compensation_period = 'annual' then o.compensation_min::numeric
        when o.compensation_period = 'monthly' then (o.compensation_min::numeric * 12)
        when o.compensation_period = 'hourly' then (o.compensation_min::numeric * 2080)
        else null::numeric
      end as annual_min,
      oc.latitude,
      oc.longitude,
      oc.precision_level
    from public.opportunities o
    join public.companies c on c.id = o.company_id
    left join public.categories cat on cat.id = o.category_id
    left join private.opportunity_coordinates oc on oc.opportunity_id = o.id
    cross join params prm
    where
      prm.coords_valid = true
      -- Active public opportunities only (closed/expired/draft never shown as nearby active roles)
      and o.status in ('published', 'closing_soon')
      and (o.application_deadline is null or o.application_deadline >= now())
      -- Full-text + keyword search
      and (
        prm.q_raw is null
        or (prm.tsq is not null and o.search_vector @@ prm.tsq)
        or lower(o.title) like '%' || prm.q_like || '%' escape '\'
        or lower(o.summary) like '%' || prm.q_like || '%' escape '\'
        or lower(c.name) like '%' || prm.q_like || '%' escape '\'
        or lower(coalesce(cat.name, '')) like '%' || prm.q_like || '%' escape '\'
      )
      -- Multi-source filter
      and (
        p_sources is null or array_length(p_sources, 1) is null
        or exists (
          select 1 from public.source_references sr
          join public.job_sources js on js.id = sr.source_id
          where sr.opportunity_id = o.id and js.is_active = true and js.slug = any(p_sources)
        )
      )
      -- Employment type
      and (
        p_employment_types is null or array_length(p_employment_types, 1) is null
        or o.employment_type::text = any(p_employment_types)
      )
      -- Experience
      and (
        p_experience is null or btrim(p_experience) = ''
        or (p_experience = 'internship' and o.employment_type = 'internship')
        or (p_experience = 'fresher' and (o.experience_band = 'fresher' or coalesce(o.min_experience_years, 99) = 0))
        or (p_experience = 'entry_0_1' and (o.experience_band = 'fresher' or (o.min_experience_years is not null and o.min_experience_years <= 1 and coalesce(o.max_experience_years, o.min_experience_years) >= 0)))
        or (p_experience = 'entry_1_2' and (o.experience_band = 'entry_0_2' or (o.min_experience_years is not null and o.min_experience_years <= 2 and coalesce(o.max_experience_years, 99) >= 1)))
        or (p_experience = 'entry_0_2' and (o.experience_band in ('fresher', 'entry_0_2') or (o.min_experience_years is not null and o.min_experience_years <= 2)))
        or (p_experience = 'mid_2_5' and (o.experience_band = 'mid_2_5' or (o.min_experience_years is not null and o.min_experience_years <= 5 and coalesce(o.max_experience_years, 99) >= 2)))
        or (p_experience = 'senior_5_plus' and (o.experience_band = 'senior_5_plus' or coalesce(o.min_experience_years, -1) >= 5 or coalesce(o.max_experience_years, -1) >= 5))
        or (p_experience = 'any' and o.experience_band = 'any')
      )
      -- Work mode (if user didn't filter out remote, remote stays in its own section)
      and (
        p_work_modes is null or array_length(p_work_modes, 1) is null
        or o.work_mode::text = any(p_work_modes)
      )
      -- Category
      and (p_category is null or btrim(p_category) = '' or cat.slug = p_category)
      -- Graduation batches
      and (p_batches is null or array_length(p_batches, 1) is null or o.graduation_batches && p_batches)
      -- Education
      and (
        p_education is null or array_length(p_education, 1) is null
        or (
          o.education is not null
          and exists (
            select 1 from unnest(p_education) as sel
            where lower(array_to_string(o.education, ' ')) like '%' || lower(sel) || '%'
               or lower(array_to_string(o.education, ' ')) like '%any graduate%'
          )
        )
      )
      -- Branches
      and (
        p_branches is null or array_length(p_branches, 1) is null
        or (
          o.accepted_branches is not null
          and exists (
            select 1 from unnest(p_branches) as br
            where lower(array_to_string(o.accepted_branches, ' ')) like '%' || lower(br) || '%'
               or lower(array_to_string(o.accepted_branches, ' ')) like '%all branches%'
               or lower(array_to_string(o.accepted_branches, ' ')) like '%any branch%'
          )
        )
      )
      -- Academic criteria
      and (
        p_has_academic_criteria is distinct from true
        or (
          nullif(btrim(coalesce(o.academic_requirements, '')), '') is not null
          or nullif(btrim(coalesce(o.backlog_policy, '')), '') is not null
        )
      )
      -- Posted within
      and (prm.min_date is null or coalesce(o.original_posted_at, o.first_discovered_at) >= prm.min_date)
      -- Compensation filters
      and (
        coalesce(p_compensation, 'any') = 'any'
        or (p_compensation = 'disclosed_only' and o.compensation_kind <> 'undisclosed')
        or (p_compensation = 'undisclosed_only' and o.compensation_kind = 'undisclosed')
        or (p_compensation = 'paid_internship' and o.employment_type = 'internship' and o.compensation_kind = 'stipend_range' and coalesce(o.compensation_max, o.compensation_min, 0) > 0)
        or (p_compensation = 'monthly_salary' and o.compensation_period = 'monthly' and o.compensation_kind in ('salary_range', 'stipend_range', 'pay_scale'))
      )
  ),
  comp_ok as (
    select f.*
    from filtered f
    where (p_ctc_min_lpa is null or (coalesce(f.annual_max, f.annual_min) is not null and coalesce(f.annual_max, f.annual_min) >= p_ctc_min_lpa * 100000))
      and (p_ctc_max_lpa is null or (coalesce(f.annual_min, f.annual_max) is not null and coalesce(f.annual_min, f.annual_max) <= p_ctc_max_lpa * 100000))
      and (
        coalesce(p_compensation, 'any') not in ('under_4_lpa', '4_to_8_lpa', '8_to_15_lpa', 'above_15_lpa')
        or (p_compensation = 'under_4_lpa' and coalesce(f.annual_min, f.annual_max) is not null and coalesce(f.annual_min, f.annual_max) <= 400000)
        or (p_compensation = '4_to_8_lpa' and coalesce(f.annual_max, f.annual_min) is not null and coalesce(f.annual_max, f.annual_min) >= 400000 and coalesce(f.annual_min, f.annual_max) <= 800000)
        or (p_compensation = '8_to_15_lpa' and coalesce(f.annual_max, f.annual_min) is not null and coalesce(f.annual_max, f.annual_min) >= 800000 and coalesce(f.annual_min, f.annual_max) <= 1500000)
        or (p_compensation = 'above_15_lpa' and coalesce(f.annual_max, f.annual_min) is not null and coalesce(f.annual_max, f.annual_min) >= 1500000)
      )
  ),
  nearby_all as (
    select
      f.id,
      round((
        6371.0088 * 2 * asin(sqrt(
          least(1::double precision,
            power(sin(radians((f.latitude - p_lat) / 2)), 2)
            + cos(radians(p_lat)) * cos(radians(f.latitude))
            * power(sin(radians((f.longitude - p_lon) / 2)), 2)
          )
        ))
      )::numeric, 1) as dist_km,
      f.precision_level,
      f.effective_posted_at,
      f.last_verified_at,
      f.application_deadline,
      coalesce(f.annual_max, f.annual_min) as eff_max
    from comp_ok f
    cross join params prm
    where f.work_mode in ('on_site', 'hybrid')
      and f.latitude is not null
      and f.longitude is not null
      -- Indexed bounding-box pre-filter
      and f.latitude between prm.lat_min and prm.lat_max
      and f.longitude between prm.lon_min and prm.lon_max
      -- Exact Haversine radius check
      and (
        6371.0088 * 2 * asin(sqrt(
          least(1::double precision,
            power(sin(radians((f.latitude - p_lat) / 2)), 2)
            + cos(radians(p_lat)) * cos(radians(f.latitude))
            * power(sin(radians((f.longitude - p_lon) / 2)), 2)
          )
        ))
      ) <= prm.rad_km
  ),
  remote_all as (
    select
      f.id,
      f.effective_posted_at,
      f.last_verified_at
    from comp_ok f
    where f.work_mode = 'remote'
  ),
  counts as (
    select
      (select count(*) from nearby_all) as total_nearby,
      (select count(*) from remote_all) as total_remote,
      (select count(*) from comp_ok where work_mode in ('on_site', 'hybrid') and (latitude is null or longitude is null)) as missing_coords_count
  ),
  nearby_page as (
    select n.id, 'nearby'::text as match_group, n.dist_km, n.precision_level
    from nearby_all n
    order by
      case when p_sort = 'distance' or p_sort is null then n.dist_km end asc nulls last,
      case when p_sort = 'compensation_high' then n.eff_max end desc nulls last,
      case when p_sort = 'verified' then n.last_verified_at end desc nulls last,
      case when p_sort = 'deadline' then n.application_deadline end asc nulls last,
      n.effective_posted_at desc
    limit (select lim from params)
    offset (select off from params)
  ),
  remote_page as (
    select r.id, 'remote_india'::text as match_group, null::numeric as dist_km, null::text as precision_level
    from remote_all r
    order by r.effective_posted_at desc, r.last_verified_at desc
    limit (select r_lim from params)
  )
  select
    combined.id,
    combined.match_group,
    combined.dist_km as distance_km,
    combined.precision_level as distance_precision,
    cnt.total_nearby,
    cnt.total_remote,
    cnt.missing_coords_count
  from (
    select * from nearby_page
    union all
    select * from remote_page
  ) combined
  cross join counts cnt;
$$;

revoke all on function public.search_nearby_opportunities(
  double precision, double precision, double precision, text, text[], text[], text, text[],
  text, numeric, numeric, integer[], text[], text[], boolean, text, text, text, integer, integer, integer
) from public;

grant execute on function public.search_nearby_opportunities(
  double precision, double precision, double precision, text, text[], text[], text, text[],
  text, numeric, numeric, integer[], text[], text[], boolean, text, text, text, integer, integer, integer
) to anon, authenticated;

commit;
