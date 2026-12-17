-- Run once: push notifications (reminders and "time to go to Be-One").
create table if not exists public.push_subs (
  id bigserial primary key,
  employee_id uuid not null references public.employees(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;   -- no policies: only the functions below and the Edge Function (service role) touch it

create or replace function public.save_push_sub(p_token text, p_sub jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare e_id uuid; ep text := p_sub ->> 'endpoint'; k1 text := p_sub -> 'keys' ->> 'p256dh'; k2 text := p_sub -> 'keys' ->> 'auth';
begin
  select id into e_id from public.employees where token = lower(trim(coalesce(p_token, '')));
  if e_id is null or ep is null or k1 is null or k2 is null or ep !~ '^https://' then return false; end if;
  insert into public.push_subs (employee_id, endpoint, p256dh, auth) values (e_id, ep, k1, k2)
  on conflict (endpoint) do update set employee_id = excluded.employee_id, p256dh = excluded.p256dh, auth = excluded.auth;
  return true;
end $$;

revoke all on function public.save_push_sub(text, jsonb) from public;
grant execute on function public.save_push_sub(text, jsonb) to anon, authenticated;
revoke all on public.push_subs from anon, authenticated;
notify pgrst, 'reload schema';
