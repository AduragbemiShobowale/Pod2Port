-- Two independent grade checks per sample; a referee decides when they disagree.
alter table lots add column if not exists grade_round int not null default 1;
alter table lots drop constraint lots_status_check;
alter table lots add constraint lots_status_check check (status = any (array['received','graded','hold','referee','rejected','allocated','shipped']));

create table if not exists grade_checks (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references lots(id) on delete cascade,
  round int not null,
  kind text not null check (kind in ('first','second','referee')),
  moisture numeric not null, foreign_matter numeric not null, mouldy numeric not null,
  slaty numeric not null, defective numeric not null, bean_count int, placenta boolean not null default false,
  grade text not null, reason text,
  graded_by uuid not null default auth.uid(),
  graded_at timestamptz not null default now(),
  unique (lot_id, round, kind),
  unique (lot_id, round, graded_by)
);
create index if not exists grade_checks_lot on grade_checks(lot_id);
create index if not exists grade_checks_by on grade_checks(graded_by);
alter table grade_checks enable row level security;
-- Blind: nobody who grades can read a check while its round is still open.
create policy "checks: director, or manager once the round is closed" on grade_checks for select to authenticated
  using ((select my_role()) = 'director'
     or ((select my_role()) = 'hub_manager' and exists (select 1 from lots l where l.id = lot_id
          and (l.status not in ('received','hold','referee') or grade_checks.round < l.grade_round))));
revoke insert, update, delete on grade_checks from anon, authenticated;

create or replace function grade_tolerance() returns json language sql immutable set search_path = public as $$
  select json_build_object('moisture',0.5,'foreign_matter',0.5,'mouldy',1.0,'slaty',1.0,'defective',1.0,'bean_count',5,'placenta','must match') $$;

create or replace function grade_lot(p_sample text, p_moisture numeric, p_fm numeric, p_mouldy numeric, p_slaty numeric,
  p_defective numeric, p_bean_count integer, p_placenta boolean)
returns json language plpgsql security definer set search_path = public as $$
declare l lots; r record; c clients; price numeric; lf record; me uuid := auth.uid(); n int; k text;
  a grade_checks; diffs text[] := '{}';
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
    if a.placenta <> coalesce(p_placenta,false) then diffs := diffs || 'placenta found by one grader only'::text; end if;
    if abs(a.moisture - p_moisture) > 0.5 then diffs := diffs || format('moisture %s%% vs %s%%', a.moisture, p_moisture); end if;
    if abs(a.foreign_matter - p_fm) > 0.5 then diffs := diffs || format('foreign matter %s%% vs %s%%', a.foreign_matter, p_fm); end if;
    if abs(a.mouldy - p_mouldy) > 1 then diffs := diffs || format('mouldy %s%% vs %s%%', a.mouldy, p_mouldy); end if;
    if abs(a.slaty - p_slaty) > 1 then diffs := diffs || format('slaty %s%% vs %s%%', a.slaty, p_slaty); end if;
    if abs(a.defective - p_defective) > 1 then diffs := diffs || format('damaged %s%% vs %s%%', a.defective, p_defective); end if;
    if a.bean_count is not null and p_bean_count is not null and a.bean_count > 0 and p_bean_count > 0
       and abs(a.bean_count - p_bean_count) > 5 then diffs := diffs || format('bean count %s vs %s', a.bean_count, p_bean_count); end if;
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

-- What this person may check next. Shows no results, only which check is due.
create or replace function grading_queue()
returns table(sample_code text, status text, stage text, round int, bags int, received_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('grader','hub_manager');
  return query
    select l.sample_code, l.status,
      case when l.status = 'referee' then 'referee'
           when exists (select 1 from grade_checks g where g.lot_id = l.id and g.round = l.grade_round) then 'second'
           else 'first' end,
      l.grade_round, l.bags, l.received_at
    from lots l
    where l.status in ('received','hold','referee')
      and not exists (select 1 from grade_checks g where g.lot_id = l.id and g.round = l.grade_round and g.graded_by = auth.uid())
    order by case when l.status = 'referee' then 0 when exists (select 1 from grade_checks g where g.lot_id = l.id and g.round = l.grade_round) then 1 else 2 end,
             l.received_at;
end $$;

-- How often each pair of graders agrees, over closed rounds.
create or replace function grader_agreement()
returns table(grader_a text, grader_b text, compared bigint, disagreed bigint, disagree_pct numeric, last_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('director','hub_manager');
  return query
    with pairs as (
      select f.lot_id, f.round, least(f.graded_by, s.graded_by) ga, greatest(f.graded_by, s.graded_by) gb,
             exists (select 1 from grade_checks x where x.lot_id = f.lot_id and x.round = f.round and x.kind = 'referee')
               or (select l.status = 'referee' from lots l where l.id = f.lot_id and l.grade_round = f.round) as dis,
             s.graded_at
      from grade_checks f join grade_checks s on s.lot_id = f.lot_id and s.round = f.round and s.kind = 'second'
      where f.kind = 'first')
    select coalesce(pa.full_name, 'Unknown'), coalesce(pb.full_name, 'Unknown'), count(*), count(*) filter (where p.dis),
           round(100.0 * count(*) filter (where p.dis) / count(*), 1), max(p.graded_at)
    from pairs p left join profiles pa on pa.id = p.ga left join profiles pb on pb.id = p.gb
    group by 1, 2 order by 5 desc;
end $$;

revoke execute on function grade_lot(text,numeric,numeric,numeric,numeric,numeric,integer,boolean), grading_queue(), grader_agreement(), grade_tolerance() from public, anon;
grant execute on function grade_lot(text,numeric,numeric,numeric,numeric,numeric,integer,boolean), grading_queue(), grader_agreement(), grade_tolerance() to authenticated;

create or replace function lots_storage() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.due_out_at := coalesce(new.received_at, now()) + interval '14 days';
  end if;
  if tg_op = 'INSERT' or new.status is distinct from old.status or new.grade is distinct from old.grade then
    new.store_slot := case new.status
      when 'received' then 'Receipt bay'
      when 'referee' then 'Receipt bay · referee check'
      when 'hold' then 'Drying yard'
      when 'rejected' then 'Returned to group'
      when 'graded' then (select name from clients where id = new.client_id) || ' block · ' || new.grade
      when 'allocated' then 'Stuffing dock'
      when 'shipped' then 'Left the hub'
      else new.store_slot end;
  end if;
  return new;
end $$;

create or replace function overview() returns json language plpgsql stable security definer set search_path = public as $$
declare cid uuid := case when my_role() = 'client' then my_client() else null end;
begin
  if my_role() is null or my_role() in ('farmer','driver') then raise exception 'Not available.'; end if;
  return json_build_object(
    'received_t', (select coalesce(sum(net_kg),0)/1000 from lots where cid is null or client_id = cid),
    'graded_t', (select coalesce(sum(net_kg),0)/1000 from lots where status in ('graded','allocated','shipped') and (cid is null or client_id = cid)),
    'awaiting_grade', (select count(*) from lots where status in ('received','hold','referee') and (cid is null or client_id = cid)),
    'referee_waiting', (select count(*) from lots where status = 'referee' and (cid is null or client_id = cid)),
    'payments_due', (select count(*) from farmer_payments where status = 'due' and (cid is null or client_id = cid)),
    'payments_late', (select count(*) from farmer_payments where status = 'due' and due_at < now() and (cid is null or client_id = cid)),
    'disputed', (select count(*) from farmer_payments where status = 'disputed' and (cid is null or client_id = cid)),
    'containers_building', (select count(*) from containers where status = 'building' and (cid is null or client_id = cid)),
    'containers_shipped', (select count(*) from containers where status in ('sealed','dispatched') and (cid is null or client_id = cid)),
    'in_transit', (select count(*) from containers where status = 'dispatched' and (cid is null or client_id = cid)),
    'delivered', (select count(*) from containers where status = 'delivered' and (cid is null or client_id = cid)),
    'orders_waiting', (select count(*) from orders where status = 'requested' and (cid is null or client_id = cid)),
    'orders_open', (select count(*) from orders where status in ('requested','accepted') and (cid is null or client_id = cid)),
    'pending_clients', (select count(*) from clients where status = 'pending' and cid is null),
    'pending_farmers', (select count(*) from farmers where status = 'pending' and cid is null),
    'enquiries_new', (select count(*) from enquiries where status = 'new' and my_role() in ('director','hub_manager')),
    'fees_ngn', (select coalesce(sum(l.net_kg / 1000 * c.fee_per_t),0) from lots l join clients c on c.id = l.client_id where l.status in ('graded','allocated','shipped') and (cid is null or l.client_id = cid)),
    'fee_per_t', (select fee_per_t from clients where id = cid),
    'past_due_out', (select count(*) from lots where status in ('received','hold','referee','graded','allocated') and due_out_at < now() and (cid is null or client_id = cid)),
    'seal_alerts', (select count(*) from containers where seal_mismatch_at is not null and status = 'dispatched' and (cid is null or client_id = cid))
  );
end $$;

create or replace function set_group_client(p_group uuid, p_client uuid) returns void language plpgsql security definer set search_path = public as $$
declare g farmer_groups; old text; nw text;
begin
  perform require_role('hub_manager','director');
  select * into g from farmer_groups where id = p_group;
  if g.id is null then raise exception 'Group not found.'; end if;
  if p_client is not distinct from g.client_id then raise exception 'That is already the group''s exporter.'; end if;
  if p_client is not null and (select status from clients where id = p_client) is distinct from 'approved' then
    raise exception 'Only an approved exporter can buy from a group.'; end if;
  -- cocoa already at the hub stays with the exporter it was received for
  if exists (select 1 from lots where group_id = g.id and status in ('received','hold','referee')) then
    raise exception 'This group has cocoa waiting to be graded. Grade it first, then change the exporter.'; end if;
  old := (select name from clients where id = g.client_id); nw := (select name from clients where id = p_client);
  update farmer_groups set client_id = p_client, client_since = case when p_client is not null then now() end where id = g.id;
  perform log_action('Changed group''s exporter', g.name || ' · ' || coalesce(old, 'none') || ' → ' || coalesce(nw, 'none'));
end $$;

-- trigger function: never called directly
revoke execute on function lots_storage() from public, anon, authenticated;
