-- Schemat bazy danych PostgreSQL dla aplikacji „Wydry Galicja” (Supabase)
-- Wklej i uruchom w Supabase -> SQL Editor -> New query.

create table if not exists public.wydry_users (
  id text primary key,
  first_name text not null,
  nickname text not null,
  color text not null,
  gps_track_color text not null,
  description text,
  joined_date text,
  avatar_url text,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by text not null,
  updated_by text not null,
  version integer not null default 1,
  deleted_at timestamptz
);

create table if not exists public.wydry_events (
  id text primary key,
  name text not null,
  edition text,
  start_date text not null,
  end_date text,
  start_time text,
  date_precision text not null default 'day',
  season_year integer not null,
  discipline text not null,
  format text not null,
  status text not null,
  organizer text,
  series_id text,
  series_name text,
  description text,
  location jsonb not null default '{}'::jsonb,
  categories jsonb not null default '[]'::jsonb,
  stages jsonb not null default '[]'::jsonb,
  nominal_distance_meters double precision,
  elevation_gain_meters integer,
  checkpoints_count integer,
  time_limit_seconds integer,
  participants_total integer,
  teams_total integer,
  weather text,
  temperature_c double precision,
  terrain_type text,
  website_url text,
  results_url text,
  rules_url text,
  notes text,
  rating integer,
  logistics jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by text not null,
  updated_by text not null,
  version integer not null default 1,
  deleted_at timestamptz
);

create index if not exists idx_wydry_events_start_date on public.wydry_events (start_date);
create index if not exists idx_wydry_events_season_year on public.wydry_events (season_year);

create table if not exists public.wydry_participations (
  id text primary key,
  event_id text not null references public.wydry_events(id) on delete cascade,
  user_id text not null references public.wydry_users(id) on delete cascade,
  status text not null,
  category_id text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by text not null,
  updated_by text not null,
  version integer not null default 1,
  deleted_at timestamptz
);

create index if not exists idx_wydry_participations_event on public.wydry_participations (event_id);

create table if not exists public.wydry_individual_results (
  id text primary key,
  event_id text not null references public.wydry_events(id) on delete cascade,
  user_id text not null references public.wydry_users(id) on delete cascade,
  category_id text,
  stage_id text,
  bib_number text,
  status text not null,
  gross_time_seconds integer,
  net_time_seconds integer,
  official_time_seconds integer,
  actual_distance_meters double precision,
  place_open integer,
  total_classified_open integer,
  place_category integer,
  total_in_category integer,
  points_earned double precision,
  penalty_points double precision,
  checkpoints_found integer,
  checkpoints_missed integer,
  over_time_limit boolean default false,
  elevation_gain_meters integer,
  avg_heart_rate integer,
  max_heart_rate integer,
  notes text,
  gps_activity_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by text not null,
  updated_by text not null,
  version integer not null default 1,
  deleted_at timestamptz
);

create index if not exists idx_wydry_ind_results_event on public.wydry_individual_results (event_id);

create table if not exists public.wydry_team_results (
  id text primary key,
  event_id text not null references public.wydry_events(id) on delete cascade,
  category_id text,
  stage_id text,
  member_user_ids jsonb not null default '[]'::jsonb,
  team_name text,
  status text not null,
  official_time_seconds integer,
  actual_distance_meters double precision,
  elevation_gain_meters integer,
  place_team integer,
  total_teams integer,
  points_earned double precision,
  penalty_points double precision,
  checkpoints_found integer,
  checkpoints_missed integer,
  over_time_limit boolean default false,
  notes text,
  gps_activity_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by text not null,
  updated_by text not null,
  version integer not null default 1,
  deleted_at timestamptz
);

create index if not exists idx_wydry_team_results_event on public.wydry_team_results (event_id);

create table if not exists public.wydry_settings (
  id text primary key,
  team_name text not null default 'Wydry Galicja',
  base_locality text not null default 'Krosno',
  base_latitude double precision,
  base_longitude double precision,
  schema_version integer not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.wydry_gps_activities (
  id text primary key,
  event_id text not null references public.wydry_events(id) on delete cascade,
  user_id text not null references public.wydry_users(id) on delete cascade,
  file_name text not null,
  format text not null,
  shared_with_team boolean not null default false,
  distance_meters integer,
  total_time_seconds integer,
  moving_time_seconds integer,
  elevation_gain_meters integer,
  elevation_loss_meters integer,
  avg_heart_rate integer,
  max_heart_rate integer,
  compact_payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by text not null,
  updated_by text not null,
  version integer not null default 1,
  deleted_at timestamptz
);

create index if not exists idx_wydry_gps_event on public.wydry_gps_activities (event_id);

-- Zabezpieczenie RLS: dostęp wyłącznie przez serwer (service_role)
alter table public.wydry_users enable row level security;
alter table public.wydry_events enable row level security;
alter table public.wydry_participations enable row level security;
alter table public.wydry_individual_results enable row level security;
alter table public.wydry_team_results enable row level security;
alter table public.wydry_settings enable row level security;
alter table public.wydry_gps_activities enable row level security;

-- Jawne uprawnienia dla service_role (wymagane przez PostgREST / nowy klucz sb_secret_)
grant usage on schema public to service_role;
grant select, insert, update, delete on table
  public.wydry_users,
  public.wydry_events,
  public.wydry_participations,
  public.wydry_individual_results,
  public.wydry_team_results,
  public.wydry_settings,
  public.wydry_gps_activities
to service_role;

-- Domyślni trzej zawodnicy drużyny (Wiesiek, Marek, Zbyszek)
insert into public.wydry_users (id, first_name, nickname, color, gps_track_color, description, joined_date, created_by, updated_by, preferences)
values
  ('usr-wiesiek', 'Wiesiek', 'Wiesiek', '#FF6900', '#FF6900', 'Nawigator i miłośnik długich marszów na orientację.', '2018-04-12', 'usr-wiesiek', 'usr-wiesiek', '{"theme":"light","accentColor":"#FF6900","defaultCalendarView":"month","defaultStatsScope":"team","defaultStatsPeriod":"all","units":"metric"}'::jsonb),
  ('usr-marek', 'Marek', 'Marek', '#005338', '#005338', 'Specjalista od biegów górskich i analizy statystyk.', '2018-04-12', 'usr-marek', 'usr-marek', '{"theme":"light","accentColor":"#FF6900","defaultCalendarView":"month","defaultStatsScope":"mine","defaultStatsPeriod":"all","units":"metric"}'::jsonb),
  ('usr-zbyszek', 'Zbyszek', 'Zbyszek', '#0369A1', '#0284C7', 'Wytrwały piechur długodystansowy i fotograf szlaków.', '2019-06-01', 'usr-zbyszek', 'usr-zbyszek', '{"theme":"light","accentColor":"#FF6900","defaultCalendarView":"month","defaultStatsScope":"team","defaultStatsPeriod":"current_year","units":"metric"}'::jsonb)
on conflict (id) do nothing;

insert into public.wydry_settings (id, team_name, base_locality, base_latitude, base_longitude, schema_version)
values ('global', 'Wydry Galicja', 'Krosno', 49.6887, 21.7706, 1)
on conflict (id) do nothing;
