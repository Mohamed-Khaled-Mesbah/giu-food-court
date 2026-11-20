-- Run against a disposable local database after applying the migrations and fictional seed.
-- The entire test rolls back, including users, assignments, and orders.
begin;
set local plpgsql.check_asserts = on;

create temporary table test_orders (label text primary key, id uuid not null);
grant select, insert on test_orders to authenticated;

create function pg_temp.expect_sqlstate(statement text, expected text)
returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlstate = expected then return; end if;
    raise;
  end;
  raise exception 'Expected SQLSTATE % for %', expected, statement;
end;
$$;

insert into auth.users (id) values
  ('a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-000000000003');

insert into public.restaurant_staff (restaurant_id, user_id) values
  ('f1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003');

update public.menu_categories set is_active = false where slug = 'pastries';
update public.menu_items set is_available = false where slug = 'taameya-wrap';

set local role anon;
do $$
begin
  assert (select count(*) from public.restaurants) = 3, 'Public catalog contains the fictional restaurants';
  assert (select count(*) from public.menu_categories) = 5, 'Public catalog hides an unpublished category';
  assert (select count(*) from public.menu_items) = 8, 'Public catalog hides items in an unpublished category';
  assert (select not is_available from public.menu_items where slug = 'taameya-wrap'), 'Sold-out items are still visible';
  perform pg_temp.expect_sqlstate('select * from public.orders', '42501');
  perform pg_temp.expect_sqlstate('select public.create_order(null, null, null, null)', '42501');
end;
$$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","user_metadata":{"role":"admin"}}';
do $$
declare
  v_grill uuid := 'f1000000-0000-4000-8000-000000000001';
  v_cafe uuid := 'f1000000-0000-4000-8000-000000000003';
  v_key uuid := 'a1000000-0000-4000-8000-000000000001';
  v_lines jsonb := '[{"menu_item_id":"f3000000-0000-4000-8000-000000000001","quantity":2},{"menu_item_id":"f3000000-0000-4000-8000-000000000003","quantity":1}]';
  v_order public.orders;
  v_retry public.orders;
begin
  perform pg_temp.expect_sqlstate('insert into public.restaurant_staff default values', '42501');
  perform pg_temp.expect_sqlstate('insert into public.orders default values', '42501');
  perform pg_temp.expect_sqlstate('insert into public.order_items default values', '42501');
  perform pg_temp.expect_sqlstate('insert into public.order_status_history default values', '42501');
  perform pg_temp.expect_sqlstate('update public.menu_items set price_piastres = 1', '42501');
  perform pg_temp.expect_sqlstate(
    'insert into public.profiles (id, display_name) values (''a0000000-0000-4000-8000-000000000002'', ''Other student'')', '42501'
  );
  insert into public.profiles (id, display_name) values (auth.uid(), 'Test student');
  update public.profiles set display_name = 'Updated student' where id = auth.uid();
  assert (select display_name from public.profiles) = 'Updated student', 'A student can maintain their own profile';

  perform pg_temp.expect_sqlstate(format('select public.create_order(%L, %L, 30, %L)', v_grill, '{}', v_key), '22023');
  perform pg_temp.expect_sqlstate(format('select public.create_order(%L, %L, 30, %L)', v_grill, '[]', v_key), '22023');
  perform pg_temp.expect_sqlstate(format('select public.create_order(%L, %L, 25, %L)', v_grill, v_lines, v_key), '22023');
  perform pg_temp.expect_sqlstate(format('select public.create_order(%L, %L, 30, %L)', v_grill,
    '[{"menu_item_id":"f3000000-0000-4000-8000-000000000001","quantity":0}]', v_key), '22023');
  perform pg_temp.expect_sqlstate(format('select public.create_order(%L, %L, 30, %L)', v_grill,
    '[{"menu_item_id":"f3000000-0000-4000-8000-000000000001","quantity":1,"unit_price_piastres":1}]', v_key), '22023');
  perform pg_temp.expect_sqlstate(format('select public.create_order(%L, %L, 30, %L)', v_grill,
    jsonb_build_array(v_lines -> 0, v_lines -> 0), v_key), '22023');
  perform pg_temp.expect_sqlstate(format('select public.create_order(%L, %L, 30, %L)', v_grill,
    '[{"menu_item_id":"f3000000-0000-4000-8000-000000000004","quantity":1}]', v_key), '22023');
  perform pg_temp.expect_sqlstate(format('select public.create_order(%L, %L, 30, %L)', v_grill,
    '[{"menu_item_id":"f3000000-0000-4000-8000-000000000002","quantity":1}]', v_key), '22023');
  perform pg_temp.expect_sqlstate(format('select public.create_order(%L, %L, 30, %L)', v_cafe,
    '[{"menu_item_id":"f3000000-0000-4000-8000-000000000009","quantity":1}]', v_key), '22023');
  assert (select count(*) from public.orders) = 0, 'Invalid checkout calls leave no orders';

  v_order := public.create_order(v_grill, v_lines, 30, v_key);
  insert into test_orders values ('grill', v_order.id);
  assert v_order.status = 'pending' and v_order.student_id = auth.uid(), 'Orders start pending under the signed-in buyer';
  assert v_order.subtotal_piastres = 29750 and v_order.total_piastres = 29750, 'Server prices both lines and sums them in piastres';
  assert v_order.requested_pickup_at = v_order.created_at + interval '30 minutes', 'Server calculates pickup time';
  assert (select sum(line_total_piastres) from public.order_items) = 29750, 'Stored line totals match the subtotal';
  assert (select changed_by from public.order_status_history) = auth.uid(), 'Initial status is audited as the buyer';

  v_retry := public.create_order(v_grill, jsonb_build_array(v_lines -> 1, v_lines -> 0), 30, v_key);
  assert v_retry.id = v_order.id, 'Reordered lines produce the same order on retry';
  assert (select count(*) from public.orders) = 1 and (select count(*) from public.order_status_history) = 1,
    'A retry leaves one order and one initial audit record';
  perform pg_temp.expect_sqlstate(format('select public.create_order(%L, %L, 45, %L)', v_grill, v_lines, v_key), '23505');
  perform pg_temp.expect_sqlstate(format('select public.create_order(%L, %L, 30, %L)', v_grill,
    jsonb_set(v_lines, '{0,quantity}', '3'), v_key), '23505');
  perform pg_temp.expect_sqlstate(format('select public.manage_order(%L, %L, ''accepted'', 15)', v_order.id, v_order.updated_at), '42501');
end;
$$;
reset role;

update public.restaurants set is_accepting_orders = false where slug = 'courtyard-grill';
update public.menu_items set price_piastres = 15000, name = 'Renamed wrap' where slug = 'chicken-shawarma';

set local role authenticated;
do $$
declare
  v_grill uuid := 'f1000000-0000-4000-8000-000000000001';
  v_lines jsonb := '[{"menu_item_id":"f3000000-0000-4000-8000-000000000001","quantity":2},{"menu_item_id":"f3000000-0000-4000-8000-000000000003","quantity":1}]';
  v_retry public.orders;
begin
  v_retry := public.create_order(v_grill, v_lines, 30, 'a1000000-0000-4000-8000-000000000001');
  assert v_retry.id = (select id from test_orders where label = 'grill') and v_retry.total_piastres = 29750,
    'Retries preserve the original order after price changes and closures';
  assert (select unit_price_piastres = 12500 and item_name = 'Chicken Shawarma Wrap' from public.order_items where quantity = 2),
    'Order lines preserve trusted price and name snapshots';
  perform pg_temp.expect_sqlstate(format('select public.create_order(%L, %L, 30, %L)', v_grill, v_lines,
    'a1000000-0000-4000-8000-000000000002'), '22023');
end;
$$;

set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated"}';
do $$
declare
  v_order public.orders;
begin
  assert (select count(*) from public.orders) = 0, 'Other students cannot read orders';
  assert (select count(*) from public.order_items) = 0, 'Other students cannot read order lines';
  assert (select count(*) from public.order_status_history) = 0, 'Other students cannot read order history';
  assert (select count(*) from public.profiles) = 0, 'Other students cannot read profiles';

  v_order := public.create_order('f1000000-0000-4000-8000-000000000002',
    '[{"menu_item_id":"f3000000-0000-4000-8000-000000000004","quantity":1}]', 15, 'a1000000-0000-4000-8000-000000000001');
  insert into test_orders values ('green', v_order.id);
  assert (select count(*) from public.orders) = 1, 'Different buyers can use the same request key and see only their own order';
end;
$$;

set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":true}';
do $$
begin
  assert (select count(*) from public.orders) = 0, 'Anonymous Auth sessions cannot read orders';
  perform pg_temp.expect_sqlstate('select public.create_order(null, null, null, null)', '42501');
  perform pg_temp.expect_sqlstate('select public.manage_order(null, null, null)', '42501');
end;
$$;

set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000003","role":"authenticated"}';
do $$
declare
  v_grill_order uuid := (select id from test_orders where label = 'grill');
  v_green_order uuid := (select id from test_orders where label = 'green');
  v_order public.orders;
  v_pending_version timestamptz := (select updated_at from public.orders where id = v_grill_order);
  v_accepted_version timestamptz;
begin
  assert (select count(*) from public.orders) = 1, 'Staff can only see orders scoped to their assignments';
  assert (select count(*) from public.order_items) = 2, 'Staff order lines respect restaurant scope';
  assert (select count(*) from public.order_status_history) = 1, 'Staff status history respects restaurant scope';
  perform pg_temp.expect_sqlstate(format('select public.manage_order(%L, clock_timestamp(), ''accepted'', 15)', v_green_order), '42501');
  perform pg_temp.expect_sqlstate('update public.orders set status = ''ready''', '42501');
  perform pg_temp.expect_sqlstate(format('select public.transition_order_status(%L, ''pending'', ''accepted'')', v_grill_order), '42501');
  perform pg_temp.expect_sqlstate(format('select public.manage_order(%L, %L, ''ready'')', v_grill_order, v_pending_version), '23514');
  perform pg_temp.expect_sqlstate(format('select public.manage_order(%L, %L, ''accepted'')', v_grill_order, v_pending_version), '22023');
  perform pg_temp.expect_sqlstate(format('select public.manage_order(%L, %L, ''cancelled'', null, ''  '')', v_grill_order, v_pending_version), '22023');
  v_order := public.manage_order(v_grill_order, v_pending_version, 'accepted', 15);
  v_accepted_version := v_order.updated_at;
  assert v_order.estimated_preparation_minutes = 15, 'An acceptance saves the confirmed ETA';
  perform pg_temp.expect_sqlstate(format('select public.manage_order(%L, %L, ''accepted'', 15)', v_grill_order, v_pending_version), '40001');
  v_order := public.manage_order(v_grill_order, v_order.updated_at, 'accepted', 25);
  assert v_order.estimated_preparation_minutes = 25, 'ETA updates preserve the current status';
  perform pg_temp.expect_sqlstate(format('select public.manage_order(%L, %L, ''preparing'')', v_grill_order, v_accepted_version), '40001');
  v_order := public.manage_order(v_grill_order, v_order.updated_at, 'preparing');
  v_order := public.manage_order(v_grill_order, v_order.updated_at, 'ready');
  v_order := public.manage_order(v_grill_order, v_order.updated_at, 'completed');
  assert v_order.status = 'completed', 'Valid transitions advance the order';
  perform pg_temp.expect_sqlstate(format('select public.manage_order(%L, %L, ''cancelled'')', v_grill_order, v_order.updated_at), '23514');
  assert (select array_agg(to_status::text order by changed_at) from public.order_status_history) =
    array['pending', 'accepted', 'preparing', 'ready', 'completed'], 'History contains exactly the committed transitions';
  assert (select count(*) from public.order_status_history where changed_by = auth.uid()) = 4,
    'History attributes every staff transition to the authenticated actor';
end;
$$;
reset role;

-- Even a privileged session is constrained by the status trigger and cross-restaurant FKs.
do $$
declare
  v_grill_order uuid := (select id from test_orders where label = 'grill');
begin
  perform pg_temp.expect_sqlstate(format('update public.orders set status = ''pending'' where id = %L', v_grill_order), '23514');
  perform pg_temp.expect_sqlstate(format(
    'insert into public.order_items (order_id, restaurant_id, menu_item_id, item_name, quantity, unit_price_piastres) values (%L, %L, %L, ''Foreign item'', 1, 100)',
    v_grill_order, 'f1000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000004'), '23503');
end;
$$;

delete from public.restaurant_staff where user_id = 'a0000000-0000-4000-8000-000000000003';
set local role authenticated;
do $$
begin
  assert (select count(*) from public.orders) = 0, 'Revoking an assignment removes subsequent staff access';
  perform pg_temp.expect_sqlstate(format('select public.manage_order(%L, clock_timestamp(), ''cancelled'')',
    (select id from test_orders where label = 'grill')), '42501');
end;
$$;

rollback;
