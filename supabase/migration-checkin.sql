-- Door check-in. Run once in the Supabase SQL editor (after schema.sql).
create table if not exists public.checkins (
  employee_id   uuid primary key references public.employees(id) on delete cascade,
  checked_in_at timestamptz not null default now(),
  checked_in_by uuid default auth.uid()
);
alter table public.checkins enable row level security;
revoke all on public.checkins from anon;
revoke all on public.checkins from authenticated;
grant select, insert, update, delete on public.checkins to authenticated;
drop policy if exists admin_all on public.checkins;
create policy admin_all on public.checkins for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
