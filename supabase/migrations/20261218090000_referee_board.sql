-- Referee page: read-only views over grade checks. No change to how grading works.

-- Which measures two checks disagree on, by name only (no values).
create or replace function check_diff_names(a grade_checks, b grade_checks) returns text[]
language sql immutable set search_path = public as $$
  select array_remove(array[
    case when a.placenta <> b.placenta then 'placenta' end,
    case when abs(a.moisture - b.moisture) > 0.5 then 'moisture' end,
    case when abs(a.foreign_matter - b.foreign_matter) > 0.5 then 'foreign matter' end,
    case when abs(a.mouldy - b.mouldy) > 1 then 'mouldy' end,
    case when abs(a.slaty - b.slaty) > 1 then 'slaty' end,
    case when abs(a.defective - b.defective) > 1 then 'damaged' end,
    case when coalesce(a.bean_count,0) > 0 and coalesce(b.bean_count,0) > 0 and abs(a.bean_count - b.bean_count) > 5 then 'bean count' end
  ], null) $$;

-- How far apart two checks are, in units of each measure's tolerance.
create or replace function check_distance(a grade_checks, b grade_checks) returns numeric
language sql immutable set search_path = public as $$
  select abs(a.moisture - b.moisture) / 0.5 + abs(a.foreign_matter - b.foreign_matter) / 0.5
       + abs(a.mouldy - b.mouldy) + abs(a.slaty - b.slaty) + abs(a.defective - b.defective)
       + case when coalesce(a.bean_count,0) > 0 and coalesce(b.bean_count,0) > 0 then abs(a.bean_count - b.bean_count) / 5.0 else 0 end
       + case when a.placenta <> b.placenta then 2 else 0 end $$;

create or replace function check_values(g grade_checks) returns json
language sql immutable set search_path = public as $$
  select json_build_object('moisture', g.moisture, 'foreign_matter', g.foreign_matter, 'mouldy', g.mouldy, 'slaty', g.slaty,
    'defective', g.defective, 'bean_count', g.bean_count, 'placenta', g.placenta, 'grade', g.grade) $$;

revoke execute on function check_diff_names(grade_checks, grade_checks), check_distance(grade_checks, grade_checks), check_values(grade_checks)
  from public, anon, authenticated;

-- Lots waiting for a referee. Names the measures that differ but never the values, so the referee stays blind.
create or replace function referee_board()
returns table(sample_code text, lot_code text, client text, bags int, net_kg numeric, disputed_at timestamptz,
  hours_waiting numeric, measures text[], first_grader text, second_grader text, round int)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('director','hub_manager');
  return query
    select l.sample_code, l.code, c.name, l.bags, l.net_kg, s.graded_at,
           round((extract(epoch from now() - s.graded_at) / 3600)::numeric, 1),
           check_diff_names(f, s), pf.full_name, ps.full_name, l.grade_round
    from lots l
    join clients c on c.id = l.client_id
    join grade_checks f on f.lot_id = l.id and f.round = l.grade_round and f.kind = 'first'
    join grade_checks s on s.lot_id = l.id and s.round = l.grade_round and s.kind = 'second'
    left join profiles pf on pf.id = f.graded_by
    left join profiles ps on ps.id = s.graded_by
    where l.status = 'referee'
    order by s.graded_at;
end $$;

-- Settled disputes: all three checks side by side, and whose check the referee was closer to.
create or replace function referee_history(p_days int default 90)
returns table(sample_code text, lot_code text, client text, round int, disputed_at timestamptz, decided_at timestamptz,
  hours_to_decide numeric, measures text[], first_grader text, second_grader text, referee text,
  first_check json, second_check json, referee_check json, final_grade text, closer text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('director','hub_manager');
  return query
    select l.sample_code, l.code, c.name, r.round, s.graded_at, r.graded_at,
           round((extract(epoch from r.graded_at - s.graded_at) / 3600)::numeric, 1),
           check_diff_names(f, s), pf.full_name, ps.full_name, pr.full_name,
           check_values(f), check_values(s), check_values(r), r.grade,
           case when abs(check_distance(f, r) - check_distance(s, r)) < 0.01 then 'tie'
                when check_distance(f, r) < check_distance(s, r) then 'first' else 'second' end
    from grade_checks r
    join lots l on l.id = r.lot_id
    join clients c on c.id = l.client_id
    join grade_checks f on f.lot_id = r.lot_id and f.round = r.round and f.kind = 'first'
    join grade_checks s on s.lot_id = r.lot_id and s.round = r.round and s.kind = 'second'
    left join profiles pf on pf.id = f.graded_by
    left join profiles ps on ps.id = s.graded_by
    left join profiles pr on pr.id = r.graded_by
    where r.kind = 'referee' and r.graded_at > now() - make_interval(days => greatest(p_days, 1))
    order by r.graded_at desc;
end $$;

-- Per grader: how many checks, how many disputes, and how often the referee sided against them.
create or replace function grader_scorecard()
returns table(grader text, checks bigint, referee_checks bigint, disputes bigint, referee_sided_against bigint, referee_sided_with bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('director','hub_manager');
  return query
    with settled as (
      select f.graded_by fb, s.graded_by sb,
             case when abs(check_distance(f, r) - check_distance(s, r)) < 0.01 then null
                  when check_distance(f, r) < check_distance(s, r) then f.graded_by else s.graded_by end winner
      from grade_checks r
      join grade_checks f on f.lot_id = r.lot_id and f.round = r.round and f.kind = 'first'
      join grade_checks s on s.lot_id = r.lot_id and s.round = r.round and s.kind = 'second'
      where r.kind = 'referee'),
    open_disputes as (
      select f.graded_by fb, s.graded_by sb from lots l
      join grade_checks f on f.lot_id = l.id and f.round = l.grade_round and f.kind = 'first'
      join grade_checks s on s.lot_id = l.id and s.round = l.grade_round and s.kind = 'second'
      where l.status = 'referee'),
    people as (select distinct graded_by id from grade_checks)
    select coalesce(p.full_name, 'Unknown'),
      (select count(*) from grade_checks g where g.graded_by = pe.id and g.kind in ('first','second')),
      (select count(*) from grade_checks g where g.graded_by = pe.id and g.kind = 'referee'),
      (select count(*) from settled x where pe.id in (x.fb, x.sb)) + (select count(*) from open_disputes o where pe.id in (o.fb, o.sb)),
      (select count(*) from settled x where pe.id in (x.fb, x.sb) and x.winner is not null and x.winner <> pe.id),
      (select count(*) from settled x where x.winner = pe.id)
    from people pe left join profiles p on p.id = pe.id
    order by 5 desc, 1;
end $$;

revoke execute on function referee_board(), referee_history(int), grader_scorecard() from public, anon;
grant execute on function referee_board(), referee_history(int), grader_scorecard() to authenticated;
