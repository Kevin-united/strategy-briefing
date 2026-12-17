-- Energy Passport: database schema for Supabase (Postgres)
-- Run this whole file once in the Supabase SQL editor (Project -> SQL Editor -> New query).
--
-- Security model
--   * Employees are NOT logged in. Each employee has a long random token (their personal link / code).
--   * The public ("anon") role cannot read or write any table directly. It can only call three
--     functions (app_state, save_profile, save_visit_prefs), and each one only touches the data of the
--     employee whose token is supplied.
--   * Admins sign in with Supabase Auth and must be listed in the "admins" table.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- helpers
create or replace function public.new_token() returns text
language plpgsql volatile as $$
declare
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';   -- no confusing characters (i, l, o, 0, 1)
  bytes bytea := gen_random_bytes(12);
  result text := '';
  i int;
begin
  for i in 0..11 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1);
  end loop;
  return result;
end $$;

-- ---------------------------------------------------------------- tables
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  features jsonb not null default jsonb_build_object(
    'match_form',   true,    -- employees can fill in / edit the Energy Twin form
    'visit_form',   true,    -- employees can rank the Be-One visit time slots
    'match_result', false,   -- employees can see their Energy Twin
    'visit_result', false    -- employees can see their assigned Be-One time slot
  )
);
insert into public.settings (id) values (1) on conflict do nothing;

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default public.new_token(),
  name text not null,
  first_name text,                         -- shown in the app (greeting and ticket); name stays the full name
  email text unique,
  role text,
  linkedin text,
  speakap_url text,                        -- optional: direct link to this person on Speakap
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  employee_id uuid primary key references public.employees(id) on delete cascade,
  answers jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.visit_slots (
  id int primary key,
  label text not null,                     -- e.g. '19:45 – 20:15'
  capacity int not null default 50 check (capacity >= 0)
);
insert into public.visit_slots (id, label, capacity) values
  (1, '19:45 – 20:15', 50),
  (2, '20:20 – 21:00', 50),
  (3, '21:05 – 22:50', 50)
on conflict do nothing;

create table if not exists public.visit_prefs (
  employee_id uuid primary key references public.employees(id) on delete cascade,
  ranking int[] not null,                  -- slot ids, most preferred first
  updated_at timestamptz not null default now()
);

create table if not exists public.visit_assignments (
  employee_id uuid primary key references public.employees(id) on delete cascade,
  slot_id int not null references public.visit_slots(id) on delete cascade,
  assigned_at timestamptz not null default now()
);

create table if not exists public.matches (
  employee_id uuid not null references public.employees(id) on delete cascade,
  partner_id uuid not null references public.employees(id) on delete cascade,
  score numeric,
  shared jsonb not null default '[]'::jsonb,
  primary key (employee_id, partner_id)
);

create table if not exists public.speakap_log (
  id bigserial primary key,
  employee_id uuid not null references public.employees(id) on delete cascade,
  partner_id uuid not null references public.employees(id) on delete cascade,
  at timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- ---------------------------------------------------------------- admin check
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------- row level security
alter table public.settings          enable row level security;
alter table public.employees         enable row level security;
alter table public.profiles          enable row level security;
alter table public.visit_slots       enable row level security;
alter table public.visit_prefs       enable row level security;
alter table public.visit_assignments enable row level security;
alter table public.matches           enable row level security;
alter table public.admins            enable row level security;

revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

do $$
declare t text;
begin
  foreach t in array array['settings','employees','profiles','visit_slots','visit_prefs','visit_assignments','matches','admins']
  loop
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- employee functions (called with the token)
create or replace function public.app_state(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  e public.employees;
  f jsonb;
  res jsonb;
begin
  select * into e from public.employees where token = lower(trim(coalesce(p_token, '')));
  if not found then
    return jsonb_build_object('error', 'invalid');
  end if;
  select features into f from public.settings where id = 1;
  res := jsonb_build_object(
    'features', f,
    'me', jsonb_build_object('name', e.name, 'first_name', e.first_name, 'role', e.role),
    'profile', (select answers from public.profiles where employee_id = e.id),
    'ranking', (select to_jsonb(ranking) from public.visit_prefs where employee_id = e.id),
    'slots', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', label) order by id), '[]'::jsonb) from public.visit_slots)
  );
  if coalesce((f ->> 'match_result')::boolean, false) then
    res := res || jsonb_build_object('matches', coalesce((
      select jsonb_agg(jsonb_build_object('name', p.name, 'role', p.role, 'linkedin', p.linkedin, 'speakap', p.speakap_url, 'pid', p.id, 'can_message', (p.email is not null and p.email <> ''), 'shared', m.shared))
      from public.matches m join public.employees p on p.id = m.partner_id
      where m.employee_id = e.id), '[]'::jsonb));
  end if;
  if coalesce((f ->> 'visit_result')::boolean, false) then
    res := res || jsonb_build_object('visit', (
      select jsonb_build_object('id', s.id, 'label', s.label)
      from public.visit_assignments a join public.visit_slots s on s.id = a.slot_id
      where a.employee_id = e.id));
  end if;
  return res;
end $$;

create or replace function public.save_profile(p_token text, p_answers jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  eid uuid;
  f jsonb;
begin
  select id into eid from public.employees where token = lower(trim(coalesce(p_token, '')));
  if eid is null then raise exception 'invalid'; end if;
  select features into f from public.settings where id = 1;
  if not coalesce((f ->> 'match_form')::boolean, false) then raise exception 'closed'; end if;
  if coalesce((f ->> 'visit_form')::boolean, false)
     and not exists (select 1 from public.visit_prefs where employee_id = eid) then raise exception 'visit_first'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 4000 then
    raise exception 'bad_input';
  end if;
  insert into public.profiles (employee_id, answers, updated_at) values (eid, p_answers, now())
  on conflict (employee_id) do update set answers = excluded.answers, updated_at = now();
end $$;

create or replace function public.save_visit_prefs(p_token text, p_ranking int[]) returns void
language plpgsql security definer set search_path = public as $$
declare
  eid uuid;
  f jsonb;
  n int;
begin
  select id into eid from public.employees where token = lower(trim(coalesce(p_token, '')));
  if eid is null then raise exception 'invalid'; end if;
  select features into f from public.settings where id = 1;
  if not coalesce((f ->> 'visit_form')::boolean, false) then raise exception 'closed'; end if;
  select count(*) into n from public.visit_slots;
  if p_ranking is null
     or coalesce(array_length(p_ranking, 1), 0) <> n
     or (select count(distinct x) from unnest(p_ranking) x) <> n
     or exists (select 1 from unnest(p_ranking) x where x not in (select id from public.visit_slots)) then
    raise exception 'bad_input';
  end if;
  insert into public.visit_prefs (employee_id, ranking, updated_at) values (eid, p_ranking, now())
  on conflict (employee_id) do update set ranking = excluded.ranking, updated_at = now();
end $$;

-- ---------------------------------------------------------------- function permissions
revoke all on function public.app_state(text)            from public;
revoke all on function public.save_profile(text, jsonb)  from public;
revoke all on function public.save_visit_prefs(text, int[]) from public;
revoke all on function public.is_admin()                 from public;
revoke all on function public.new_token()                from public;
grant execute on function public.app_state(text)            to anon, authenticated;
grant execute on function public.save_profile(text, jsonb)  to anon, authenticated;
grant execute on function public.save_visit_prefs(text, int[]) to anon, authenticated;
grant execute on function public.is_admin()                 to authenticated;
grant execute on function public.new_token()                to authenticated;

-- ---------------------------------------------------------------- make the first admin (run separately, after creating the user)
-- 1. Supabase dashboard -> Authentication -> Users -> Add user (email + password).
-- 2. Then run, with that email:
--    insert into public.admins (user_id) select id from auth.users where email = 'you@company.com';
