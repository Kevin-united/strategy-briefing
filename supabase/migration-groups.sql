-- Be-One groups and visit scans. Run once in the Supabase SQL editor (after schema.sql).
create table if not exists public.groups (
  id serial primary key,
  name text not null unique,
  created_at timestamptz not null default now()
);
alter table public.employees add column if not exists group_id int references public.groups(id) on delete set null;

-- One row per person and direction: 'in' = arrived at Be-One, 'out' = back from Be-One.
create table if not exists public.visit_scans (
  employee_id uuid not null references public.employees(id) on delete cascade,
  kind text not null check (kind in ('in', 'out')),
  at timestamptz not null default now(),
  by uuid default auth.uid(),
  primary key (employee_id, kind)
);

alter table public.groups      enable row level security;
alter table public.visit_scans enable row level security;
revoke all on public.groups, public.visit_scans from anon;
revoke all on public.groups, public.visit_scans from authenticated;
grant select, insert, update, delete on public.groups, public.visit_scans to authenticated;
grant usage, select on sequence public.groups_id_seq to authenticated;
drop policy if exists admin_all on public.groups;
drop policy if exists admin_all on public.visit_scans;
create policy admin_all on public.groups      for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_all on public.visit_scans for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Employees now also get their group name together with their time slot (once the slot is published).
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
      select jsonb_agg(jsonb_build_object('name', p.name, 'role', p.role, 'linkedin', p.linkedin, 'speakap', p.speakap_url, 'pid', p.id, 'first_name', p.first_name, 'email', p.email, 'can_message', (p.email is not null and p.email <> ''), 'shared', m.shared))
      from public.matches m join public.employees p on p.id = m.partner_id
      where m.employee_id = e.id), '[]'::jsonb));
  end if;
  if coalesce((f ->> 'visit_result')::boolean, false) then
    res := res || jsonb_build_object(
      'visit', (select jsonb_build_object('id', s.id, 'label', s.label)
                from public.visit_assignments a join public.visit_slots s on s.id = a.slot_id
                where a.employee_id = e.id),
      'group', (select g.name from public.groups g where g.id = e.group_id));
  end if;
  return res;
end $$;
