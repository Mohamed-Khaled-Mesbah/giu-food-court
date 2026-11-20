-- Run after all migrations on a disposable database. The fixture is rolled back.
begin;
set local plpgsql.check_asserts = on;

create temporary table team_fixture as
select number, gen_random_uuid() as restaurant_id, gen_random_uuid() as staff_id,
  gen_random_uuid() as category_id, gen_random_uuid() as menu_item_id
from generate_series(1, 10) as number;
alter table team_fixture add column order_id uuid;
grant select, update on team_fixture to authenticated;

insert into auth.users (id) select staff_id from team_fixture;
insert into auth.users (id) values ('a0000000-0000-4000-8000-000000000099');
insert into public.restaurants (id, slug, name, description, symbol, accent, is_active, is_accepting_orders)
select restaurant_id, 'staff-test-' || number, 'Staff test ' || number, 'Temporary fixture', '', '#14382A', true, true
from team_fixture;
insert into public.menu_categories (id, restaurant_id, slug, name, is_active)
select category_id, restaurant_id, 'mains', 'Mains', true from team_fixture;
insert into public.menu_items (id, restaurant_id, category_id, slug, name, description, price_piastres, is_active, is_available)
select menu_item_id, restaurant_id, category_id, 'lunch', 'Lunch', 'Temporary fixture', 4500, true, true from team_fixture;
insert into public.restaurant_staff (restaurant_id, user_id) select restaurant_id, staff_id from team_fixture;

set local role authenticated;
set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000099","role":"authenticated"}';
do $$
declare
  v_team record;
  v_order public.orders;
begin
  for v_team in select * from team_fixture loop
    v_order := public.create_order(v_team.restaurant_id,
      jsonb_build_array(jsonb_build_object('menu_item_id', v_team.menu_item_id, 'quantity', 1)), 30, gen_random_uuid());
    update team_fixture set order_id = v_order.id where number = v_team.number;
  end loop;
end;
$$;
reset role;

update public.restaurants set is_active = false, is_accepting_orders = false
where id = (select restaurant_id from team_fixture where number = 1);

set local role authenticated;
do $$
declare
  v_team record;
  v_order public.orders;
  v_foreign_order uuid;
begin
  for v_team in select * from team_fixture loop
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_team.staff_id, 'role', 'authenticated')::text, true);
    assert (select count(*) from public.restaurant_staff) = 1, 'A staff member sees only their own assignment';
    assert (select id from public.orders) = v_team.order_id, 'Each of ten staff sees only the assigned restaurant order';
    assert (select order_id from public.order_items) = v_team.order_id, 'Items follow order scope';
    assert (select order_id from public.order_status_history) = v_team.order_id, 'History follows order scope';

    select order_id into v_foreign_order from team_fixture where number <> v_team.number limit 1;
    begin
      perform public.manage_order(v_foreign_order, clock_timestamp(), 'accepted', 15);
      raise exception 'Another restaurant order was accepted';
    exception when insufficient_privilege then null;
    end;

    if v_team.number = 1 then
      assert exists (select 1 from public.restaurants where id = v_team.restaurant_id), 'Assigned staff can see their inactive restaurant';
      assert not exists (select 1 from public.menu_categories where restaurant_id = v_team.restaurant_id), 'Inactive catalog remains hidden';
      select * into v_order from public.orders where id = v_team.order_id;
      v_order := public.manage_order(v_order.id, v_order.updated_at, 'cancelled', null, '  Kitchen closed  ');
      assert v_order.status = 'cancelled' and v_order.rejection_reason = 'Kitchen closed', 'Rejection uses the existing enum and saves a reason';
    end if;
  end loop;
end;
$$;

set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000099","role":"authenticated"}';
do $$
begin
  assert (select count(*) from public.orders) = 10, 'The buyer can see their orders across ten restaurants';
  assert (select rejection_reason from public.orders where id = (select order_id from team_fixture where number = 1)) = 'Kitchen closed',
    'The buyer can read their order rejection reason';
end;
$$;

rollback;
