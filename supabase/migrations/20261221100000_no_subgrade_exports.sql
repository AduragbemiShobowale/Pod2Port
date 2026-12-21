-- Sub-grade is not an export grade: exporters cannot order it, and the hub cannot accept such an order.
-- Processors and licensed buying agents (traders) can still order Sub-grade.

create or replace function place_order(p_grade text, p_containers integer, p_destination text, p_needed_by date, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare c clients; o orders;
begin
  perform require_role('client');
  select * into c from clients where id = my_client();
  if c.status <> 'approved' then raise exception 'Your company is not approved to order right now.'; end if;
  if p_grade not in ('Grade I','Grade II','Sub-grade') then raise exception 'Choose a grade.'; end if;
  if p_grade = 'Sub-grade' and c.kind = 'exporter' then
    raise exception 'Sub-grade is not an export grade. Exporters can order Grade I or Grade II.'; end if;
  if p_containers is null or p_containers < 1 or p_containers > 20 then raise exception 'Order between 1 and 20 containers.'; end if;
  if coalesce(trim(p_destination),'') = '' then raise exception 'Say where the cocoa should be delivered.'; end if;
  if p_needed_by is null or p_needed_by < current_date + 3 then raise exception 'Give the hub at least 3 days.'; end if;
  insert into orders(client_id, grade, containers, destination, needed_by, note, created_by)
    values (c.id, p_grade, p_containers, trim(p_destination), p_needed_by, nullif(trim(p_note),''), auth.uid()) returning * into o;
  perform log_action('Order placed', o.code || ' · ' || c.name || ' · ' || p_containers || ' × ' || p_grade);
  return o.code;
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
    if o.grade = 'Sub-grade' and (select kind from clients where id = o.client_id) = 'exporter' then
      raise exception 'Sub-grade is not an export grade. Decline this order and tell the exporter why.'; end if;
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
