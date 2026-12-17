-- Energy Twin update. Run ONCE in the Supabase SQL editor (after the other migrations).
-- 1) The form has no sliders any more: matching uses the five multiple-choice questions only
--    (weights: goals 30%, fleet 22%, media 16%, recharge 16%, motivators 16%).
-- 2) Employees must save their Be-One time choice before they can save the Energy Twin form
--    (only while the Be-One time form is open).

create or replace function public.ep_run_matching(p_only_unmatched boolean) returns text
language plpgsql security definer set search_path = public as $$
declare
  n int; i int; j int; x int; y int; k int; r record;
  ids uuid[]; m1 int[]; m2 int[]; m3 int[]; m4 int[]; m5 int[];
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
         array_agg(public.ep_mask(p.answers,'motivators') order by p.employee_id)
  into ids, m1, m2, m3, m4, m5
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
      v := 0.22::float8 * public.ep_jac(m1[i], m1[j])
         + 0.16::float8 * public.ep_jac(m2[i], m2[j])
         + 0.30::float8 * least(1::float8, public.ep_jac(m3[i], m3[j])
              + case when ((m3[i] & 1) <> 0 and (m3[j] & 2) <> 0) or ((m3[j] & 1) <> 0 and (m3[i] & 2) <> 0) then 0.6::float8 else 0::float8 end)
         + 0.16::float8 * public.ep_jac(m4[i], m4[j])
         + 0.16::float8 * public.ep_jac(m5[i], m5[j]);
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
