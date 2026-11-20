-- Run on a disposable Supabase database after opening a local Realtime connection
-- so today's managed messages partition exists. All fixtures and policies roll back.
begin;
set local plpgsql.check_asserts = on;

create policy giu_test_broad_realtime_grant on realtime.messages
  for all to anon, authenticated using (true) with check (true);

create temporary table notification_fixture as
select gen_random_uuid() as buyer, gen_random_uuid() as staff, gen_random_uuid() as outsider,
  gen_random_uuid() as restaurant, gen_random_uuid() as other_restaurant, gen_random_uuid() as order_id;
grant select on notification_fixture to anon, authenticated;

insert into auth.users (id)
select buyer from notification_fixture union all select staff from notification_fixture
union all select outsider from notification_fixture;
insert into public.restaurants (id, slug, name, description, symbol, accent)
select restaurant, 'rt-' || restaurant::text, 'Realtime fixture', '', '', '#14382A' from notification_fixture
union all
select other_restaurant, 'rt-' || other_restaurant::text, 'Another Realtime fixture', '', '', '#14382A' from notification_fixture;
insert into public.restaurant_staff (restaurant_id, user_id)
select restaurant, staff from notification_fixture union all select other_restaurant, outsider from notification_fixture;

select set_config('request.jwt.claims', jsonb_build_object('sub', buyer, 'role', 'authenticated')::text, true)
from notification_fixture;
insert into public.orders (
  id, restaurant_id, student_id, idempotency_key, pickup_minutes, requested_pickup_at,
  subtotal_piastres, created_at, updated_at
)
select order_id, restaurant, buyer, gen_random_uuid(), 30, statement_timestamp() + interval '30 minutes',
  5000, statement_timestamp(), statement_timestamp() from notification_fixture;

do $$
declare f record;
begin
  select * into f from notification_fixture;
  assert (select count(*) from realtime.messages
    where topic in ('student-orders:' || f.buyer, 'restaurant-orders:' || f.restaurant)
      and private and event = 'orders_changed' and payload - 'id' = '{}'::jsonb) = 2,
    'Order inserts emit two private signals with no application data. Check the Realtime partition if no rows were written.';
end;
$$;

set local role authenticated;
do $$
declare
  f record;
  buyer_topic text;
  staff_topic text;
  other_topic text;
begin
  select * into f from notification_fixture;
  buyer_topic := 'student-orders:' || f.buyer;
  staff_topic := 'restaurant-orders:' || f.restaurant;
  other_topic := 'validation:' || f.order_id;

  perform set_config('realtime.topic', buyer_topic, true);
  assert (select count(*) from realtime.messages where topic = buyer_topic) = 1, 'The buyer can receive their signal';
  assert not exists (select 1 from realtime.messages where topic = staff_topic), 'The buyer cannot read the restaurant signal';

  perform set_config('request.jwt.claims', jsonb_build_object('sub', f.staff, 'role', 'authenticated')::text, true);
  assert not exists (select 1 from realtime.messages where topic = buyer_topic), 'Staff cannot read a private buyer topic';
  perform set_config('realtime.topic', staff_topic, true);
  assert (select count(*) from realtime.messages where topic = staff_topic) = 1, 'Assigned staff can receive the restaurant signal';

  insert into realtime.messages (id, topic, extension, event, payload, private)
  values (gen_random_uuid(), other_topic, 'broadcast', 'validation', '{}', true);
  assert (select count(*) from realtime.messages where topic = other_topic) = 1, 'Unrelated channels retain their existing policies';
  begin
    insert into realtime.messages (id, topic, extension, event, payload, private)
    values (gen_random_uuid(), staff_topic, 'broadcast', 'orders_changed', '{}', true);
    raise exception 'Staff could publish a forged order notification';
  exception when insufficient_privilege then null;
  end;
  update realtime.messages set payload = '{"forged":true}' where topic = staff_topic;
  assert not found, 'Staff cannot update an order notification';
  begin
    update realtime.messages set topic = staff_topic where topic = other_topic;
    raise exception 'Staff could move an unrelated message to a protected topic';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', f.outsider, 'role', 'authenticated')::text, true);
  assert not exists (select 1 from realtime.messages where topic = staff_topic), 'Another restaurant cannot receive the signal';
  perform set_config('realtime.topic', buyer_topic, true);
  assert not exists (select 1 from realtime.messages where topic = buyer_topic), 'An unrelated user cannot receive the buyer signal';

  perform set_config('request.jwt.claims', jsonb_build_object('sub', f.buyer, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  assert not exists (select 1 from realtime.messages where topic = buyer_topic), 'Anonymous Auth is denied even at the matching UUID';
end;
$$;

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
begin
  assert not exists (select 1 from realtime.messages as message join notification_fixture as fixture
    on message.topic = 'student-orders:' || fixture.buyer or message.topic = 'restaurant-orders:' || fixture.restaurant),
    'The public API role cannot read protected notifications even with a broad policy';
end;
$$;

reset role;
delete from public.restaurant_staff using notification_fixture as fixture
where restaurant_staff.user_id = fixture.staff and restaurant_staff.restaurant_id = fixture.restaurant;
set local role authenticated;
do $$
declare f record;
begin
  select * into f from notification_fixture;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', f.staff, 'role', 'authenticated')::text, true);
  perform set_config('realtime.topic', 'restaurant-orders:' || f.restaurant, true);
  assert not exists (select 1 from realtime.messages where topic = 'restaurant-orders:' || f.restaurant),
    'A new authorization check rejects staff whose membership has been removed';
end;
$$;

rollback;
