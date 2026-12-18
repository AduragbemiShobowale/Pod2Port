-- APPLY AFTER MERGE. Changes live behaviour.
-- When two checks disagree, the activity log and the second grader's screen name the measures
-- that differ but no longer show either grader's numbers. The full values stay in grade_checks,
-- readable by the director and by the hub manager once the dispute is settled (Referee page).

create or replace function grade_lot(p_sample text, p_moisture numeric, p_fm numeric, p_mouldy numeric, p_slaty numeric,
  p_defective numeric, p_bean_count integer, p_placenta boolean)
returns json language plpgsql security definer set search_path = public as $$
declare l lots; r record; c clients; price numeric; lf record; me uuid := auth.uid(); n int; k text;
  a grade_checks; b grade_checks; diffs text[] := '{}';
  f_m numeric; f_fm numeric; f_mo numeric; f_sl numeric; f_de numeric; f_bc int; f_pl boolean;
begin
  perform require_role('grader','hub_manager');
  if least(p_moisture, p_fm, p_mouldy, p_slaty, p_defective) < 0 or greatest(p_moisture, p_fm, p_mouldy, p_slaty, p_defective) > 100
    then raise exception 'Each result must be a percentage between 0 and 100.'; end if;
  select * into l from lots where sample_code = upper(trim(p_sample)) for update;
  if l.id is null then raise exception 'No lot has sample code %.', p_sample; end if;
  if l.status not in ('received','hold','referee') then raise exception 'Sample % has already been graded.', l.sample_code; end if;
  if exists (select 1 from grade_checks where lot_id = l.id and round = l.grade_round and graded_by = me) then
    raise exception 'You have already checked sample % in this round. A different grader must do the next check.', l.sample_code;
  end if;

  if l.status = 'referee' then k := 'referee';
  else
    select count(*) into n from grade_checks where lot_id = l.id and round = l.grade_round;
    k := case when n = 0 then 'first' else 'second' end;
  end if;

  select * into r from grade_of(p_moisture, p_fm, p_mouldy, p_slaty, p_defective, p_bean_count, p_placenta);
  insert into grade_checks(lot_id, round, kind, moisture, foreign_matter, mouldy, slaty, defective, bean_count, placenta, grade, reason, graded_by)
    values (l.id, l.grade_round, k, p_moisture, p_fm, p_mouldy, p_slaty, p_defective, p_bean_count, coalesce(p_placenta,false), r.grade, r.reason, me);

  if k = 'first' then
    perform log_action('First grade check', l.sample_code || ' (round ' || l.grade_round || ')');
    return json_build_object('stage','first','lot',l.code,'sample',l.sample_code);
  end if;

  if k = 'second' then
    select * into a from grade_checks where lot_id = l.id and round = l.grade_round and kind = 'first';
    select * into b from grade_checks where lot_id = l.id and round = l.grade_round and kind = 'second';
    diffs := check_diff_names(a, b);
    if cardinality(diffs) > 0 then
      update lots set status = 'referee' where id = l.id;
      perform log_action('Graders disagree', l.sample_code || ': ' || array_to_string(diffs, '; '));
      return json_build_object('stage','referee','lot',l.code,'sample',l.sample_code,'differences',diffs);
    end if;
    f_m := round((a.moisture + p_moisture) / 2, 2); f_fm := round((a.foreign_matter + p_fm) / 2, 2);
    f_mo := round((a.mouldy + p_mouldy) / 2, 2); f_sl := round((a.slaty + p_slaty) / 2, 2);
    f_de := round((a.defective + p_defective) / 2, 2);
    f_bc := case when coalesce(a.bean_count,0) > 0 and coalesce(p_bean_count,0) > 0 then round((a.bean_count + p_bean_count) / 2.0)
                 else greatest(coalesce(a.bean_count,0), coalesce(p_bean_count,0)) end;
    f_pl := coalesce(p_placenta,false);
  else
    f_m := p_moisture; f_fm := p_fm; f_mo := p_mouldy; f_sl := p_slaty; f_de := p_defective; f_bc := p_bean_count; f_pl := coalesce(p_placenta,false);
  end if;

  select * into r from grade_of(f_m, f_fm, f_mo, f_sl, f_de, f_bc, f_pl);
  insert into grades(lot_id, moisture, foreign_matter, mouldy, slaty, defective, bean_count, placenta, grade, reason, graded_by)
    values (l.id, f_m, f_fm, f_mo, f_sl, f_de, f_bc, f_pl, r.grade, r.reason, me);
  update lots set grade = r.grade,
    status = case when r.grade like 'Hold%' then 'hold' when r.grade = 'Rejected' then 'rejected' else 'graded' end,
    grade_round = case when r.grade like 'Hold%' then grade_round + 1 else grade_round end
    where id = l.id;
  if r.grade in ('Grade I','Grade II','Sub-grade') then
    select * into c from clients where id = l.client_id;
    price := case r.grade when 'Grade I' then coalesce(l.price_g1, c.price_grade1)
                          when 'Grade II' then coalesce(l.price_g2, c.price_grade2)
                          else coalesce(l.price_sub, c.price_sub) end;
    for lf in select * from lot_farmers where lot_id = l.id loop
      insert into farmer_payments(lot_id, farmer_id, client_id, kg, amount, due_at)
        values (l.id, lf.farmer_id, l.client_id, lf.kg, round(lf.kg * price), now() + interval '48 hours')
        on conflict do nothing;
    end loop;
  end if;
  perform log_action('Graded sample', l.sample_code || ' → ' || r.grade || case k when 'second' then ' (two checks agreed)' else ' (referee decided)' end);
  return json_build_object('stage','final','decided_by', case k when 'second' then 'agreement' else 'referee' end,
    'grade', r.grade, 'reason', r.reason, 'lot', l.code, 'sample', l.sample_code);
end $$;
