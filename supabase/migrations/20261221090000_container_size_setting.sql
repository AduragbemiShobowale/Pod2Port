-- Bags per container becomes a hub setting instead of a fixed 200.
-- The setting is copied onto each order when it is placed and onto each container when it is opened,
-- so changing it later never changes what an exporter already ordered or a container being filled.
-- With the setting left at 200 (its starting value) the hub behaves exactly as before.

create table if not exists hub_settings (
  id boolean primary key default true check (id),           -- one row only
  container_bags int not null default 200 check (container_bags between 20 and 600),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
insert into hub_settings(id) values (true) on conflict do nothing;
alter table hub_settings enable row level security;          -- no policies: read through hub_settings(), write through set_container_bags()

create or replace function container_bags_setting() returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select container_bags from hub_settings where id), 200)
$$;
revoke execute on function container_bags_setting() from public, anon;

alter table orders add column if not exists container_bags int not null default 200;
alter table orders alter column container_bags set default container_bags_setting();
alter table containers add column if not exists capacity_bags int not null default 200;
alter table containers alter column capacity_bags set default container_bags_setting();

-- readable by anyone signed in (clients need it to place orders)
create or replace function hub_settings() returns json
language plpgsql stable security definer set search_path = public as $$
declare s hub_settings;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select * into s from hub_settings where id;
  return json_build_object('container_bags', s.container_bags, 'bag_kg', 62.5,
    'updated_at', s.updated_at, 'updated_by_name', (select full_name from profiles where id = s.updated_by));
end $$;
revoke execute on function hub_settings() from public, anon;
grant execute on function hub_settings() to authenticated;

create or replace function set_container_bags(p_bags int, p_note text default null)
returns json language plpgsql security definer set search_path = public as $$
declare old int;
begin
  perform require_role('director');
  if p_bags is null or p_bags < 20 or p_bags > 600 then raise exception 'Bags per container must be between 20 and 600.'; end if;
  select container_bags into old from hub_settings where id for update;
  if old = p_bags then raise exception 'Bags per container is already %.', p_bags; end if;
  update hub_settings set container_bags = p_bags, updated_by = auth.uid(), updated_at = now() where id;
  perform log_action('Changed bags per container', old || ' → ' || p_bags
    || coalesce(' · “' || nullif(trim(p_note), '') || '”', '') || ' · applies to orders placed from now on');
  return json_build_object('container_bags', p_bags, 'was', old);
end $$;
revoke execute on function set_container_bags(int, text) from public, anon;
grant execute on function set_container_bags(int, text) to authenticated;

create or replace function add_lot_to_container(p_container uuid, p_lot uuid)
returns void language plpgsql security definer set search_path = public as $$
declare k containers; l lots; used int;
begin
  perform require_role('hub_manager');
  select * into k from containers where id = p_container for update;
  select * into l from lots where id = p_lot;
  if k.status <> 'building' then raise exception 'This container is already sealed.'; end if;
  if l.status <> 'graded' then raise exception 'Only graded lots that are not in a container can be added.'; end if;
  if l.client_id <> k.client_id then raise exception 'This lot belongs to a different client.'; end if;
  if l.grade <> k.grade then raise exception 'This lot is %, the container is for %.', l.grade, k.grade; end if;
  select coalesce(sum(x.bags),0) into used from container_lots cl join lots x on x.id = cl.lot_id where cl.container_id = k.id;
  if used + l.bags > k.capacity_bags then
    raise exception 'That would make % bags. Container % takes %.', used + l.bags, k.code, k.capacity_bags; end if;
  insert into container_lots(container_id, lot_id) values (k.id, l.id);
  update lots set status = 'allocated' where id = l.id;
  perform log_action('Added lot to container', l.code || ' → ' || k.code);
end $$;

create or replace function seal_container(p_container uuid, p_seal text)
returns void language plpgsql security definer set search_path = public as $$
declare k containers; used int; late int; ckind text; other text;
begin
  perform require_role('hub_manager');
  select * into k from containers where id = p_container for update;
  if k.id is null then raise exception 'Container not found.'; end if;
  if k.status <> 'building' then raise exception 'Container % is already sealed (seal %). A seal cannot be changed.', k.code, k.seal_no; end if;
  select kind into ckind from clients where id = k.client_id;
  select coalesce(sum(x.bags),0) into used from container_lots cl join lots x on x.id = cl.lot_id where cl.container_id = k.id;
  if used <> k.capacity_bags then raise exception 'Container % is sealed at exactly % bags. It has %.', k.code, k.capacity_bags, used; end if;
  if ckind = 'exporter' and not (k.fpis and k.naqs) then raise exception 'FPIS and NAQS certificates are both needed before sealing an export container.'; end if;
  select count(*) into late from farmer_payments where client_id = k.client_id and status = 'due' and due_at + interval '24 hours' < now();
  if late > 0 then raise exception 'Dispatch hold: this client has % farmer payment(s) unpaid more than 72 hours after grading.', late; end if;
  if coalesce(trim(p_seal),'') = '' then raise exception 'Enter the seal number.'; end if;
  select code into other from containers where upper(seal_no) = upper(trim(p_seal)) and id <> k.id;
  if other is not null then raise exception 'Seal % is already recorded on container %. Check the number on the seal.', upper(trim(p_seal)), other; end if;
  update containers set status = 'sealed', seal_no = upper(trim(p_seal)), sealed_at = now() where id = k.id;
  perform log_action('Sealed container', k.code || ' · seal ' || upper(trim(p_seal)));
end $$;

create or replace function decide_order(p_order uuid, p_accept boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare o orders; i int;
begin
  perform require_role('hub_manager','director');
  select * into o from orders where id = p_order;
  if o.id is null then raise exception 'Order not found.'; end if;
  if o.status <> 'requested' then raise exception 'This order has already been answered.'; end if;
  if p_accept then
    if (select status from clients where id = o.client_id) <> 'approved' then raise exception 'This exporter is not approved right now.'; end if;
    update orders set status = 'accepted', reason = nullif(trim(p_reason),''), decided_by = auth.uid(), decided_at = now() where id = o.id;
    for i in 1..o.containers loop
      insert into containers(client_id, grade, order_id, destination, capacity_bags) values (o.client_id, o.grade, o.id, o.destination, o.container_bags);
    end loop;
    perform log_action('Order accepted', o.code || ' · ' || o.containers || ' container(s) of ' || o.container_bags || ' bags opened');
  else
    if coalesce(trim(p_reason),'') = '' then raise exception 'Tell the exporter why the order is declined.'; end if;
    update orders set status = 'declined', reason = trim(p_reason), decided_by = auth.uid(), decided_at = now() where id = o.id;
    perform log_action('Order declined', o.code || ' · ' || trim(p_reason));
  end if;
end $$;

create or replace function open_container_for_order(p_order uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare o orders; have int; cid uuid;
begin
  perform require_role('hub_manager');
  select * into o from orders where id = p_order;
  if o.id is null then raise exception 'Order not found.'; end if;
  if o.status <> 'accepted' then raise exception 'Containers can only be opened for an accepted order.'; end if;
  select count(*) into have from containers where order_id = o.id;
  if have >= o.containers then raise exception '% already has all % container(s) it asked for.', o.code, o.containers; end if;
  insert into containers(client_id, grade, order_id, destination, capacity_bags) values (o.client_id, o.grade, o.id, o.destination, o.container_bags) returning id into cid;
  perform log_action('Opened container', (select code from containers where id = cid) || ' for ' || o.code);
  return cid;
end $$;
