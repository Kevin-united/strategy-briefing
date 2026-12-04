-- Automatic PowerMatch. Run once in the Supabase SQL editor (after schema.sql).
--
-- How it works
--   * A job runs every minute (pg_cron) and counts the employees who completed the form.
--   * From 100 completed forms (min) it pairs everybody. It pairs again at 150, 200, ... (every `step`).
--   * While "Show PowerMatch" is OFF, every run re-pairs everybody from scratch (best overall result).
--   * Once "Show PowerMatch" is ON, existing pairs stay fixed. People who complete the form later
--     are paired with each other as soon as there are two of them (a trio when odd).
--   * Admin settings (min, step, on/off, run now) live in the admin page.
-- The scoring below mirrors js/shared.js (score + pairUp). If you change the questions or weights, change both.

alter table public.settings
  add column if not exists auto_match      jsonb   not null default jsonb_build_object('enabled', true, 'min', 100, 'step', 50),
  add column if not exists match_requested boolean not null default false,
  add column if not exists match_grid      int     not null default 0,
  add column if not exists match_last_total int    not null default 0,
  add column if not exists match_last_at   timestamptz,
  add column if not exists match_last_info text;

-- ---------------------------------------------------------------- helpers
create or replace function public.ep_cat_keys(cat text) returns text[]
language sql immutable as $$
  select case cat
    when 'fleet'      then array['electric','shared','charging','leasing','greener','routing']
    when 'media'      then array['podcasts','newsletters','linkedin','video','events','books']
    when 'goals'      then array['mentee','mentor','collab','learn','expertise','newrole','people']
    when 'recharge'   then array['sport','nature','reading','family','music','mindful','cooking','travel']
    when 'motivators' then array['recognition','growth','impact','team','autonomy','reward']
  end
$$;

-- bit mask of the valid options a person picked in one category
create or replace function public.ep_mask(a jsonb, cat text) returns int
language sql immutable as $$
  select coalesce(sum(1 << (u.i - 1)::int), 0)::int
  from unnest(public.ep_cat_keys(cat)) with ordinality as u(key, i)
  where jsonb_typeof(a -> cat) = 'array' and (a -> cat) ? u.key
$$;

create or replace function public.ep_slider(a jsonb, k text) returns float8
language sql immutable as $$
  select case when jsonb_typeof(a -> 'sl' -> k) = 'number'
              then greatest(0::float8, least(100::float8, (a -> 'sl' ->> k)::float8)) else 50::float8 end
$$;

create or replace function public.ep_complete(a jsonb) returns boolean
language sql immutable as $$
  select public.ep_mask(a, 'fleet') <> 0 and public.ep_mask(a, 'media') <> 0 and public.ep_mask(a, 'goals') <> 0
     and public.ep_mask(a, 'recharge') <> 0 and public.ep_mask(a, 'motivators') <> 0
$$;

create or replace function public.ep_pc(x int) returns int
language sql immutable strict as $$ select bit_count(int4send(x))::int $$;

create or replace function public.ep_jac(a int, b int) returns float8
language sql immutable as $$
  select case when public.ep_pc(a) + public.ep_pc(b) = 0 then 0::float8
              else public.ep_pc(a & b)::float8 / (public.ep_pc(a) + public.ep_pc(b) - public.ep_pc(a & b)) end
$$;

create or replace function public.ep_keys(mask int, cat text) returns text[]
language sql immutable as $$
  select coalesce(array_agg(k order by i), '{}')
  from unnest(public.ep_cat_keys(cat)) with ordinality as u(k, i)
  where (mask & (1 << (u.i - 1)::int)) <> 0
$$;

-- ---------------------------------------------------------------- the matching
-- p_only_unmatched = false: re-pair everybody (deletes the saved matches first)
-- p_only_unmatched = true : keep the saved matches, pair only the people who have none yet
create or replace function public.ep_run_matching(p_only_unmatched boolean) returns text
language plpgsql security definer set search_path = public as $$
declare
  n int; i int; j int; x int; y int; k int; r record;
  ids uuid[]; m1 int[]; m2 int[]; m3 int[]; m4 int[]; m5 int[];
  s1 float8[]; s2 float8[]; s3 float8[]; s4 float8[]; s5 float8[];
  mx float8[];
  used boolean[]; pa int[] := '{}'; pb int[] := '{}'; np int := 0; leftover int[] := '{}';
  improved boolean := true; passes int := 0; t0 timestamptz := clock_timestamp();
  a int; b int; c int; d int; cur float8; alt1 float8; alt2 float8; best float8; bi int; v float8;
  tr int := 0;
begin
  -- load everybody who completed the form (and, in incremental mode, has no match yet), ordered by id
  select array_agg(p.employee_id order by p.employee_id),
         array_agg(public.ep_mask(p.answers,'fleet') order by p.employee_id),
         array_agg(public.ep_mask(p.answers,'media') order by p.employee_id),
         array_agg(public.ep_mask(p.answers,'goals') order by p.employee_id),
         array_agg(public.ep_mask(p.answers,'recharge') order by p.employee_id),
         array_agg(public.ep_mask(p.answers,'motivators') order by p.employee_id),
         array_agg(public.ep_slider(p.answers,'plan') order by p.employee_id),
         array_agg(public.ep_slider(p.answers,'spot') order by p.employee_id),
         array_agg(public.ep_slider(p.answers,'meet') order by p.employee_id),
         array_agg(public.ep_slider(p.answers,'rhythm') order by p.employee_id),
         array_agg(public.ep_slider(p.answers,'reward') order by p.employee_id)
  into ids, m1, m2, m3, m4, m5, s1, s2, s3, s4, s5
  from public.profiles p join public.employees e on e.id = p.employee_id
  where public.ep_complete(p.answers)
    and (not p_only_unmatched or not exists (select 1 from public.matches m where m.employee_id = p.employee_id));

  n := coalesce(array_length(ids, 1), 0);
  if not p_only_unmatched then delete from public.matches where employee_id is not null; end if;
  if n < 2 then return 'not enough completed forms (' || n || ')'; end if;

  -- score matrix (flat, row-major, 1-based): mx[(i-1)*n + j]
  mx := array_fill(0::float8, array[n * n]);
  for i in 1..n loop
    for j in i+1..n loop
      v := 0.20::float8 * public.ep_jac(m1[i], m1[j])
         + 0.15::float8 * public.ep_jac(m2[i], m2[j])
         + 0.25::float8 * least(1::float8, public.ep_jac(m3[i], m3[j])
              + case when ((m3[i] & 1) <> 0 and (m3[j] & 2) <> 0) or ((m3[j] & 1) <> 0 and (m3[i] & 2) <> 0) then 0.6::float8 else 0::float8 end)
         + 0.15::float8 * public.ep_jac(m4[i], m4[j])
         + 0.15::float8 * public.ep_jac(m5[i], m5[j])
         + 0.10::float8 * (1 - ((abs(s1[i]-s1[j]) + abs(s2[i]-s2[j]) + abs(s3[i]-s3[j]) + abs(s4[i]-s4[j]) + abs(s5[i]-s5[j])) / 5::float8) / 100::float8);
      mx[(i-1)*n + j] := v; mx[(j-1)*n + i] := v;
    end loop;
  end loop;

  -- greedy: best remaining pair first (ties: lowest indexes first)
  used := array_fill(false, array[n]);
  for r in
    select ii as i, jj as j from (
      select ii, jj, mx[(ii-1)*n + jj] as sc from generate_series(1, n) ii, generate_series(1, n) jj where jj > ii
    ) q order by sc desc, ii, jj
  loop
    if not used[r.i] and not used[r.j] then
      used[r.i] := true; used[r.j] := true; np := np + 1; pa := pa || r.i; pb := pb || r.j;
      exit when np * 2 + 1 >= n;
    end if;
  end loop;
  for i in 1..n loop if not used[i] then leftover := leftover || i; end if; end loop;

  -- local improvement: swap partners between two pairs when that raises the total
  while improved and passes < 30 and clock_timestamp() - t0 < interval '120 seconds' loop
    improved := false; passes := passes + 1;
    for x in 1..np loop
      for y in x+1..np loop
        a := pa[x]; b := pb[x]; c := pa[y]; d := pb[y];
        cur := mx[(a-1)*n + b] + mx[(c-1)*n + d];
        alt1 := mx[(a-1)*n + c] + mx[(b-1)*n + d];
        alt2 := mx[(a-1)*n + d] + mx[(b-1)*n + c];
        if alt1 > cur + 1e-9 and alt1 >= alt2 then
          pa[x] := a; pb[x] := c; pa[y] := b; pb[y] := d; improved := true;
        elsif alt2 > cur + 1e-9 then
          pa[x] := a; pb[x] := d; pa[y] := b; pb[y] := c; improved := true;
        end if;
      end loop;
    end loop;
  end loop;

  -- write the rows
  create temp table if not exists _ep_pairs (i int, j int) on commit drop;
  truncate _ep_pairs;
  for k in 1..np loop
    insert into _ep_pairs values (pa[k], pb[k]), (pb[k], pa[k]);
  end loop;
  foreach x in array leftover loop                    -- the odd one out joins the best-fitting pair
    best := -1; bi := 0;
    for k in 1..np loop
      v := mx[(x-1)*n + pa[k]] + mx[(x-1)*n + pb[k]];
      if v > best then best := v; bi := k; end if;
    end loop;
    if bi > 0 then
      insert into _ep_pairs values (x, pa[bi]), (x, pb[bi]), (pa[bi], x), (pb[bi], x);
      tr := tr + 1;
    end if;
  end loop;

  insert into public.matches (employee_id, partner_id, score, shared)
  select ids[p.i], ids[p.j], round((mx[(p.i-1)*n + p.j])::numeric, 3),
         to_jsonb(public.ep_keys(m1[p.i] & m1[p.j], 'fleet') || public.ep_keys(m3[p.i] & m3[p.j], 'goals')
               || public.ep_keys(m5[p.i] & m5[p.j], 'motivators') || public.ep_keys(m4[p.i] & m4[p.j], 'recharge')
               || public.ep_keys(m2[p.i] & m2[p.j], 'media')
               || case when ((m3[p.i] & 1) <> 0 and (m3[p.j] & 2) <> 0) or ((m3[p.j] & 1) <> 0 and (m3[p.i] & 2) <> 0)
                       then array['mentor_fit'] else '{}'::text[] end)
  from _ep_pairs p
  on conflict (employee_id, partner_id) do update set score = excluded.score, shared = excluded.shared;

  return n || ' people, ' || np || ' pairs' || case when tr > 0 then ' + ' || tr || ' trio' else '' end
         || ' (' || round(extract(epoch from clock_timestamp() - t0)::numeric, 1) || ' s)';
end $$;

-- ---------------------------------------------------------------- the scheduler tick (runs every minute)
create or replace function public.ep_auto_match_tick() returns text
language plpgsql security definer set search_path = public as $$
declare
  st public.settings; mn int; stp int; enabled boolean; completed int; unmatched int; grid int;
  published boolean; info text := 'idle';
begin
  if not pg_try_advisory_xact_lock(727001) then return 'busy'; end if;
  select * into st from public.settings where id = 1;
  enabled := coalesce((st.auto_match ->> 'enabled')::boolean, true);
  mn  := greatest(2, coalesce((st.auto_match ->> 'min')::int, 100));
  stp := greatest(1, coalesce((st.auto_match ->> 'step')::int, 50));
  published := coalesce((st.features ->> 'match_result')::boolean, false);
  select count(*) into completed from public.profiles p join public.employees e on e.id = p.employee_id where public.ep_complete(p.answers);

  if published then
    select count(*) into unmatched from public.profiles p join public.employees e on e.id = p.employee_id
      where public.ep_complete(p.answers) and not exists (select 1 from public.matches m where m.employee_id = p.employee_id);
    if unmatched >= 2 and (enabled or st.match_requested) then
      info := 'late completers: ' || public.ep_run_matching(true);
    end if;
  else
    grid := case when completed >= mn then mn + ((completed - mn) / stp) * stp else 0 end;
    if completed >= 2 and (st.match_requested or (enabled and grid > 0 and grid > st.match_grid)) then
      info := 'full: ' || public.ep_run_matching(false);
      update public.settings set match_grid = greatest(match_grid, grid) where id = 1;
    end if;
  end if;

  if info <> 'idle' then
    update public.settings set match_requested = false, match_last_total = completed, match_last_at = now(), match_last_info = info where id = 1;
  elsif st.match_requested then
    update public.settings set match_requested = false, match_last_info = 'not enough completed forms yet' where id = 1;
  end if;
  return info;
end $$;

-- Admin backup: the admin page can trigger a tick too (the minute job is the main route).
create or replace function public.admin_run_tick() returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return public.ep_auto_match_tick();
end $$;

-- ---------------------------------------------------------------- permissions
revoke all on function public.ep_run_matching(boolean) from public, anon, authenticated;
revoke all on function public.ep_auto_match_tick()     from public, anon, authenticated;
revoke all on function public.admin_run_tick()         from public, anon;
grant execute on function public.admin_run_tick() to authenticated;

-- ---------------------------------------------------------------- schedule (needs the pg_cron extension)
do $$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.unschedule('ep-auto-match') where exists (select 1 from cron.job where jobname = 'ep-auto-match');
  perform cron.schedule('ep-auto-match', '* * * * *', 'select public.ep_auto_match_tick()');
exception when others then
  raise notice 'pg_cron could not be enabled (%). Enable it under Database > Extensions, then run this file again.', sqlerrm;
end $$;
