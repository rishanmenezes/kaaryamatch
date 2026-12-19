-- =============================================================================
-- India Job Radar — Initial PostgreSQL / Supabase Schema (Milestone 1 Blueprint)
-- =============================================================================
-- Entities covered:
--   1. companies
--   2. opportunities
--   3. job_sources
--   4. source_references
--   5. opportunity_status_history
--   6. hiring_events
--   7. skills
--   8. categories
--   9. locations
--  10. admin_accounts
--
-- Security posture:
-- - NO public candidate accounts or candidate registration tables.
-- - Public users receive read-only access ONLY to published/closing_soon
--   opportunities and active reference metadata via Row Level Security (RLS).
-- - `admin_accounts` and `opportunity_status_history` are strictly locked down
--   from anonymous access.
-- - All writes happen server-side via authenticated admin sessions or service
--   role ingestion jobs from permitted APIs/feeds/manual curation.
-- =============================================================================

create extension if not exists "pgcrypto";

-- Enums
do $$ begin
  create type sector_type as enum ('private', 'public_sector', 'government', 'non_profit');
exception when duplicate_object then null; end $$;

do $$ begin
  create type opportunity_status as enum ('draft', 'published', 'closing_soon', 'closed', 'expired', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type employment_type as enum (
    'full_time', 'internship', 'off_campus', 'campus_drive', 'walk_in',
    'apprenticeship', 'graduate_trainee', 'government', 'contract', 'part_time'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type experience_band as enum ('fresher', 'entry_0_2', 'mid_2_5', 'senior_5_plus', 'any');
exception when duplicate_object then null; end $$;

do $$ begin
  create type work_mode as enum ('on_site', 'hybrid', 'remote');
exception when duplicate_object then null; end $$;

do $$ begin
  create type compensation_kind as enum ('salary_range', 'stipend_range', 'pay_scale', 'unpaid', 'undisclosed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type compensation_period as enum ('annual', 'monthly', 'hourly');
exception when duplicate_object then null; end $$;

do $$ begin
  create type source_access_method as enum (
    'public_api', 'authorized_feed', 'licensed_provider', 'employer_integration', 'manual_curation'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type hiring_event_type as enum (
    'walk_in', 'off_campus_drive', 'campus_drive', 'application_deadline', 'exam_date', 'info_session'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type admin_role as enum ('super_admin', 'curator', 'reviewer');
exception when duplicate_object then null; end $$;

-- 1. Locations
create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  city text not null,
  state text not null,
  country char(2) not null default 'IN' check (country = 'IN'),
  region text not null,
  is_remote_proxy boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

-- 3. Skills
create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  domain text not null default 'General',
  created_at timestamptz not null default now()
);

-- 4. Job Sources (permitted acquisition channels only)
create table if not exists public.job_sources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  access_method source_access_method not null,
  website_url text not null,
  attribution_label text not null,
  terms_reference_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Companies
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  sector sector_type not null default 'private',
  industry text not null,
  description text not null default '',
  headquarters_city text not null,
  headquarters_state text not null,
  company_size_label text,
  careers_url text,
  website_url text,
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.company_locations (
  company_id uuid not null references public.companies(id) on delete cascade,
  location_id uuid not null references public.locations(id) on delete restrict,
  primary key (company_id, location_id)
);

-- 6. Administrator Accounts (strictly private; linked to auth.users in Milestone X)
create table if not exists public.admin_accounts (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  email text not null unique,
  role admin_role not null default 'reviewer',
  is_active boolean not null default false,
  mfa_required boolean not null default true,
  created_at timestamptz not null default now(),
  last_sign_in_at timestamptz
);

-- 7. Opportunities (canonical deduplicated openings)
create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  company_id uuid not null references public.companies(id) on delete restrict,
  category_id uuid references public.categories(id) on delete set null,
  title text not null,
  summary text not null,
  description_paragraphs text[] not null default '{}',
  responsibilities text[] not null default '{}',
  education text[],
  graduation_batches integer[],
  eligibility_notes text[],
  experience_band experience_band not null default 'any',
  min_experience_years numeric(4,1),
  max_experience_years numeric(4,1),
  compensation_kind compensation_kind not null default 'undisclosed',
  compensation_currency char(3) not null default 'INR',
  compensation_min integer,
  compensation_max integer,
  compensation_period compensation_period,
  compensation_notes text,
  work_mode work_mode not null default 'on_site',
  employment_type employment_type not null default 'full_time',
  status opportunity_status not null default 'draft',
  application_deadline timestamptz,
  application_instructions text[] not null default '{}',
  official_application_url text,
  vacancy_count integer check (vacancy_count is null or vacancy_count > 0),
  first_discovered_at timestamptz not null default now(),
  last_verified_at timestamptz not null default now(),
  search_tsv tsvector generated always as (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(summary, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_opportunities_status_deadline
  on public.opportunities (status, application_deadline);
create index if not exists idx_opportunities_company
  on public.opportunities (company_id);
create index if not exists idx_opportunities_employment_type
  on public.opportunities (employment_type);
create index if not exists idx_opportunities_first_discovered
  on public.opportunities (first_discovered_at desc);
create index if not exists idx_opportunities_search_tsv
  on public.opportunities using gin (search_tsv);

create table if not exists public.opportunity_locations (
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  location_id uuid not null references public.locations(id) on delete restrict,
  primary key (opportunity_id, location_id)
);

create table if not exists public.opportunity_skills (
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete restrict,
  requirement_level text not null default 'required' check (requirement_level in ('required', 'preferred')),
  primary key (opportunity_id, skill_id, requirement_level)
);

-- 8. Source References (many-to-one mapping: same opening across multiple platforms)
create table if not exists public.source_references (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  source_id uuid not null references public.job_sources(id) on delete restrict,
  external_job_id text,
  source_url text not null,
  application_url text not null,
  is_primary boolean not null default false,
  discovered_at timestamptz not null default now(),
  last_verified_at timestamptz not null default now(),
  unique (opportunity_id, source_id, source_url)
);

create index if not exists idx_source_references_opportunity
  on public.source_references (opportunity_id);

-- 9. Opportunity Status History (audit trail)
create table if not exists public.opportunity_status_history (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  from_status opportunity_status,
  to_status opportunity_status not null,
  reason text,
  changed_by_admin_id uuid references public.admin_accounts(id) on delete set null,
  changed_at timestamptz not null default now()
);

-- 10. Hiring Events (walk-ins, off-campus drives, deadlines, exams)
create table if not exists public.hiring_events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  company_id uuid not null references public.companies(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  event_type hiring_event_type not null,
  location_id uuid not null references public.locations(id) on delete restrict,
  venue_details text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  registration_url text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_hiring_events_starts_at
  on public.hiring_events (starts_at asc);

-- =============================================================================
-- Row Level Security (RLS)
-- =============================================================================
alter table public.locations enable row level security;
alter table public.categories enable row level security;
alter table public.skills enable row level security;
alter table public.job_sources enable row level security;
alter table public.companies enable row level security;
alter table public.company_locations enable row level security;
alter table public.opportunities enable row level security;
alter table public.opportunity_locations enable row level security;
alter table public.opportunity_skills enable row level security;
alter table public.source_references enable row level security;
alter table public.hiring_events enable row level security;
alter table public.opportunity_status_history enable row level security;
alter table public.admin_accounts enable row level security;

-- Public read-only access to published discovery data (no login required)
create policy "public_read_locations" on public.locations for select using (true);
create policy "public_read_categories" on public.categories for select using (true);
create policy "public_read_skills" on public.skills for select using (true);
create policy "public_read_active_sources" on public.job_sources for select using (is_active = true);
create policy "public_read_companies" on public.companies for select using (true);
create policy "public_read_company_locations" on public.company_locations for select using (true);
create policy "public_read_published_opportunities" on public.opportunities
  for select using (status in ('published', 'closing_soon', 'closed'));
create policy "public_read_opportunity_locations" on public.opportunity_locations for select using (true);
create policy "public_read_opportunity_skills" on public.opportunity_skills for select using (true);
create policy "public_read_source_references" on public.source_references
  for select using (
    exists (
      select 1 from public.opportunities o
      where o.id = opportunity_id
        and o.status in ('published', 'closing_soon', 'closed')
    )
  );
create policy "public_read_hiring_events" on public.hiring_events for select using (true);

-- Explicitly no anonymous policies on admin_accounts or opportunity_status_history.
-- Access is denied by default until dedicated admin policies are added in a later milestone.
