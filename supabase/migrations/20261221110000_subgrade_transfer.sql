-- Sub-grade lots an exporter cannot ship can be sold on to a processor or licensed buying agent.
-- The exporter offers a graded Sub-grade lot at a price per kg; the buyer accepts or declines.
-- On acceptance the lot changes owner. The hub records the deal but never holds the money:
-- the buyer pays the exporter directly. Farmer payments stay with the exporter (who bought
-- from the farmers at grading), and so does the hub fee for grading the lot.

create table if not exists lot_transfers (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references lots(id) on delete cascade,
  from_client uuid not null references clients(id),
  to_client uuid not null references clients(id),
  price_per_kg numeric not null check (price_per_kg > 0),
  kg numeric not null,
  amount numeric generated always as (round(price_per_kg * kg)) stored,
  note text,
  status text not null default 'offered' check (status in ('offered','accepted','declined','withdrawn')),
  reason text,
  offered_by uuid default auth.uid(),
  offered_at timestamptz not null default now(),
  answered_by uuid,
  answered_at timestamptz
);
create unique index if not exists lot_transfers_one_open on lot_transfers(lot_id) where status = 'offered';
create index if not exists lot_transfers_to on lot_transfers(to_client, status);
create index if not exists lot_transfers_from on lot_transfers(from_client, status);
alter table lot_transfers enable row level security;
drop policy if exists "staff and both parties" on lot_transfers;
create policy "staff and both parties" on lot_transfers for select to authenticated
  using ((select is_staff()) or from_client = (select my_client()) or to_client = (select my_client()));

-- who graded it for: the fee and farmer payments stay with this client after a transfer.
-- Deliberately NOT a foreign key: a second lots→clients link makes every `lots?select=clients(...)`
-- embed ambiguous and breaks the app (PGRST201).
alter table lots add column if not exists graded_for uuid;

-- an exporter keeps seeing lots it sold on (its farmer payments point at them)
create or replace function my_lot_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select lot_id from lot_farmers where farmer_id = my_farmer()
  union select id from lots where client_id = my_client() and my_client() is not null
  union select lot_id from lot_transfers where from_client = my_client() and status = 'accepted' and my_client() is not null
$$;

-- the store slot follows the owner
create or replace function lots_storage() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.due_out_at := coalesce(new.received_at, now()) + interval '14 days';
  end if;
  if tg_op = 'INSERT' or new.status is distinct from old.status or new.grade is distinct from old.grade
     or new.client_id is distinct from old.client_id then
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
revoke execute on function lots_storage() from public, anon, authenticated;

-- buyers an exporter may offer to: approved processors and buying agents (names only)
create or replace function subgrade_buyers() returns table(id uuid, name text, kind text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('client','hub_manager','director');
  return query select c.id, c.name, c.kind from clients c
    where c.status = 'approved' and c.kind in ('processor','trader') order by c.name;
end $$;

create or replace function offer_lot(p_lot uuid, p_to uuid, p_price numeric, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare l lots; me clients; t clients; tid uuid;
begin
  perform require_role('client');
  select * into me from clients where id = my_client();
  select * into l from lots where id = p_lot for update;
  if l.id is null or l.client_id <> me.id then raise exception 'That lot is not yours.'; end if;
  if me.kind <> 'exporter' then raise exception 'Only exporters sell on Sub-grade lots. You can order Sub-grade directly.'; end if;
  if l.status <> 'graded' or l.grade <> 'Sub-grade' then raise exception 'Only graded Sub-grade lots that are not in a container can be offered.'; end if;
  if exists (select 1 from lot_transfers where lot_id = l.id and status = 'offered') then
    raise exception 'Lot % is already offered to a buyer. Withdraw that offer first.', l.code; end if;
  select * into t from clients where id = p_to;
  if t.id is null or t.status <> 'approved' or t.kind not in ('processor','trader') then
    raise exception 'Choose an approved processor or buying agent.'; end if;
  if p_price is null or p_price <= 0 then raise exception 'Enter a price per kg.'; end if;
  insert into lot_transfers(lot_id, from_client, to_client, price_per_kg, kg, note)
    values (l.id, me.id, t.id, p_price, l.net_kg, nullif(trim(p_note),'')) returning id into tid;
  perform log_action('Sub-grade lot offered', l.code || ' · ' || me.name || ' → ' || t.name || ' · ₦' || p_price || '/kg');
  return tid;
end $$;

create or replace function withdraw_offer(p_transfer uuid) returns void
language plpgsql security definer set search_path = public as $$
declare x lot_transfers;
begin
  perform require_role('client');
  select * into x from lot_transfers where id = p_transfer for update;
  if x.id is null or x.from_client <> my_client() then raise exception 'Offer not found.'; end if;
  if x.status <> 'offered' then raise exception 'This offer has already been answered.'; end if;
  update lot_transfers set status = 'withdrawn', answered_by = auth.uid(), answered_at = now() where id = x.id;
  perform log_action('Sub-grade offer withdrawn', (select code from lots where id = x.lot_id));
end $$;

create or replace function answer_offer(p_transfer uuid, p_accept boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare x lot_transfers; l lots; buyer clients;
begin
  perform require_role('client');
  select * into x from lot_transfers where id = p_transfer for update;
  if x.id is null or x.to_client <> my_client() then raise exception 'Offer not found.'; end if;
  if x.status <> 'offered' then raise exception 'This offer has already been answered or withdrawn.'; end if;
  select * into buyer from clients where id = x.to_client;
  select * into l from lots where id = x.lot_id for update;
  if not p_accept then
    update lot_transfers set status = 'declined', reason = nullif(trim(p_reason),''), answered_by = auth.uid(), answered_at = now() where id = x.id;
    perform log_action('Sub-grade offer declined', l.code || ' · ' || buyer.name);
    return;
  end if;
  if buyer.status <> 'approved' then raise exception 'Your company is not approved to buy right now.'; end if;
  if l.client_id <> x.from_client or l.status <> 'graded' or l.grade <> 'Sub-grade' then
    raise exception 'Lot % is no longer available.', l.code; end if;
  update lots set graded_for = coalesce(graded_for, client_id), client_id = x.to_client where id = l.id;
  update lot_transfers set status = 'accepted', answered_by = auth.uid(), answered_at = now() where id = x.id;
  perform log_action('Sub-grade lot sold on', l.code || ' · ' || (select name from clients where id = x.from_client)
    || ' → ' || buyer.name || ' · ' || x.kg || ' kg × ₦' || x.price_per_kg || ' = ₦' || round(x.price_per_kg * x.kg));
end $$;

-- the hub fee stays with the client the lot was graded for
create or replace function overview() returns json
language plpgsql stable security definer set search_path = public as $$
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
    'fees_ngn', (select coalesce(sum(l.net_kg / 1000 * c.fee_per_t),0) from lots l join clients c on c.id = coalesce(l.graded_for, l.client_id)
                 where l.status in ('graded','allocated','shipped') and (cid is null or coalesce(l.graded_for, l.client_id) = cid)),
    'fee_per_t', (select fee_per_t from clients where id = cid),
    'past_due_out', (select count(*) from lots where status in ('received','hold','referee','graded','allocated') and due_out_at < now() and (cid is null or client_id = cid)),
    'seal_alerts', (select count(*) from containers where seal_mismatch_at is not null and status = 'dispatched' and (cid is null or client_id = cid)),
    'subgrade_offers_in', (select count(*) from lot_transfers where status = 'offered' and cid is not null and to_client = cid),
    'subgrade_unsold', (select count(*) from lots l join clients c on c.id = l.client_id where l.status = 'graded' and l.grade = 'Sub-grade'
                        and c.kind = 'exporter' and (cid is null or l.client_id = cid)
                        and not exists (select 1 from lot_transfers x where x.lot_id = l.id and x.status = 'offered'))
  );
end $$;

revoke execute on function subgrade_buyers(), offer_lot(uuid, uuid, numeric, text), withdraw_offer(uuid),
  answer_offer(uuid, boolean, text) from public, anon;
grant execute on function subgrade_buyers(), offer_lot(uuid, uuid, numeric, text), withdraw_offer(uuid),
  answer_offer(uuid, boolean, text) to authenticated;

-- what each party sees of an offer (the buyer cannot read the exporter's row or the lot until it accepts)
create or replace function lot_offers() returns json
language plpgsql stable security definer set search_path = public as $$
declare cid uuid := my_client();
begin
  perform require_role('client','hub_manager','director');
  return coalesce((select json_agg(json_build_object(
      'id', x.id, 'status', x.status, 'price_per_kg', x.price_per_kg, 'kg', x.kg, 'amount', x.amount,
      'note', x.note, 'reason', x.reason, 'offered_at', x.offered_at, 'answered_at', x.answered_at,
      'lot_id', l.id, 'lot_code', l.code, 'bags', l.bags, 'group_name', g.name,
      'seller', s.name, 'buyer', b.name, 'buyer_kind', b.kind) order by x.offered_at desc)
    from lot_transfers x join lots l on l.id = x.lot_id left join farmer_groups g on g.id = l.group_id
    join clients s on s.id = x.from_client join clients b on b.id = x.to_client
    where my_role() in ('hub_manager','director') or x.from_client = cid or x.to_client = cid), '[]'::json);
end $$;
revoke execute on function lot_offers() from public, anon;
grant execute on function lot_offers() to authenticated;
