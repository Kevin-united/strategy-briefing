-- Run once on an existing project: e-mail message to the Energy Twin (sent through Resend).
alter table public.employees add column if not exists first_name text;
alter table public.employees add column if not exists speakap_url text;

create table if not exists public.speakap_log (
  id bigserial primary key,
  employee_id uuid not null references public.employees(id) on delete cascade,
  partner_id uuid not null references public.employees(id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.speakap_log enable row level security;   -- no policies: only the Edge Function (service role) touches it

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
    res := res || jsonb_build_object(
      'visit', (select jsonb_build_object('id', s.id, 'label', s.label)
                from public.visit_assignments a join public.visit_slots s on s.id = a.slot_id
                where a.employee_id = e.id),
      'group', (select g.name from public.groups g where g.id = e.group_id));
  end if;
  return res;
end $$;

notify pgrst, 'reload schema';
