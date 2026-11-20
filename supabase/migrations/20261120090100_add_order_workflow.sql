create schema food_court_private;
revoke all on schema food_court_private from public, anon, authenticated, service_role;

-- The trigger validates each transition and records its actor in the same transaction.
create function food_court_private.record_order_status()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_previous_status public.order_status;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception using errcode = '23514', message = 'New orders must start as pending.';
    end if;
  else
    v_previous_status := old.status;
    if not (case v_previous_status
      when 'pending' then new.status in ('accepted', 'cancelled')
      when 'accepted' then new.status in ('preparing', 'cancelled')
      when 'preparing' then new.status in ('ready', 'cancelled')
      when 'ready' then new.status = 'completed'
      else false
    end) then
      raise exception using errcode = '23514', message = 'Invalid order status transition.';
    end if;
  end if;

  insert into public.order_status_history (order_id, from_status, to_status, changed_by, changed_at)
  values (new.id, v_previous_status, new.status, auth.uid(), new.updated_at);
  return null;
end;
$$;

revoke all on function food_court_private.record_order_status() from public, anon, authenticated, service_role;

create trigger record_order_status
after insert or update of status on public.orders
for each row execute function food_court_private.record_order_status();

create function public.create_order(
  p_restaurant_id uuid,
  p_items jsonb,
  p_pickup_minutes integer,
  p_idempotency_key uuid
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_items jsonb;
  v_existing_items jsonb;
  v_priced_items jsonb;
  v_item_count integer;
  v_found_count integer;
  v_subtotal_piastres bigint;
  v_created_at timestamptz;
begin
  if v_student_id is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true' then
    raise exception using errcode = '42501', message = 'Sign in with a permanent account to place an order.';
  end if;

  if p_restaurant_id is null or p_idempotency_key is null
     or p_pickup_minutes is null or p_pickup_minutes not in (15, 30, 45) then
    raise exception using errcode = '22023', message = 'Provide a restaurant, a request key, and a valid pickup option.';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Order items must be an array.';
  end if;

  if jsonb_array_length(p_items) not between 1 and 30 then
    raise exception using errcode = '22023', message = 'Choose between 1 and 30 distinct menu items.';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_items) as item(value)
    where case jsonb_typeof(item.value)
      when 'object' then
        (item.value - 'menu_item_id' - 'quantity') <> '{}'::jsonb
        or jsonb_typeof(item.value -> 'menu_item_id') is distinct from 'string'
        or jsonb_typeof(item.value -> 'quantity') is distinct from 'number'
        or (item.value ->> 'quantity') !~ '^[1-9][0-9]?$'
      else true
    end
  ) then
    raise exception using errcode = '22023', message = 'Each line must contain only a menu item ID and a whole quantity from 1 to 99.';
  end if;

  select count(distinct item.menu_item_id),
    jsonb_agg(jsonb_build_object('menu_item_id', item.menu_item_id, 'quantity', item.quantity) order by item.menu_item_id)
  into v_item_count, v_items
  from jsonb_to_recordset(p_items) as item(menu_item_id uuid, quantity integer);

  if v_item_count <> jsonb_array_length(p_items) then
    raise exception using errcode = '22023', message = 'Each menu item can appear only once in an order.';
  end if;

  -- Serialize retries for this caller and key. The unique constraint also prevents duplicates.
  perform pg_advisory_xact_lock(hashtextextended('giu-food-court-order:' || v_student_id::text || ':' || p_idempotency_key::text, 0));

  select customer_order.* into v_order
  from public.orders as customer_order
  where customer_order.student_id = v_student_id and customer_order.idempotency_key = p_idempotency_key;

  if found then
    select jsonb_agg(jsonb_build_object('menu_item_id', line.menu_item_id, 'quantity', line.quantity) order by line.menu_item_id)
    into v_existing_items
    from public.order_items as line where line.order_id = v_order.id;

    if v_order.restaurant_id <> p_restaurant_id or v_order.pickup_minutes <> p_pickup_minutes
       or v_existing_items is distinct from v_items then
      raise exception using errcode = '23505', message = 'This request key already belongs to a different order request.';
    end if;

    return v_order;
  end if;

  -- Keep current prices and availability stable until the order and its snapshots commit.
  perform 1 from public.restaurants as restaurant
  where restaurant.id = p_restaurant_id and restaurant.is_active and restaurant.is_accepting_orders
  for share of restaurant;

  if not found then
    raise exception using errcode = '22023', message = 'This restaurant is not accepting orders.';
  end if;

  select count(*), sum(line.unit_price_piastres::bigint * line.quantity), jsonb_agg(to_jsonb(line))
  into v_found_count, v_subtotal_piastres, v_priced_items
  from (
    select menu_item.id as menu_item_id, menu_item.name as item_name,
      menu_item.price_piastres as unit_price_piastres, requested.quantity
    from jsonb_to_recordset(v_items) as requested(menu_item_id uuid, quantity integer)
    join public.menu_items as menu_item on menu_item.id = requested.menu_item_id
    join public.menu_categories as category on category.id = menu_item.category_id
    where menu_item.restaurant_id = p_restaurant_id
      and menu_item.is_active and menu_item.is_available and category.is_active
    order by menu_item.id
    for share of menu_item, category
  ) as line;

  if v_found_count <> v_item_count then
    raise exception using errcode = '22023', message = 'One or more items are unavailable at this restaurant.';
  end if;

  v_created_at := clock_timestamp();
  insert into public.orders (
    restaurant_id, student_id, idempotency_key, pickup_minutes, requested_pickup_at,
    subtotal_piastres, created_at, updated_at
  ) values (
    p_restaurant_id, v_student_id, p_idempotency_key, p_pickup_minutes,
    v_created_at + make_interval(mins => p_pickup_minutes), v_subtotal_piastres, v_created_at, v_created_at
  ) returning * into v_order;

  insert into public.order_items (order_id, restaurant_id, menu_item_id, item_name, quantity, unit_price_piastres)
  select v_order.id, p_restaurant_id, line.menu_item_id, line.item_name, line.quantity, line.unit_price_piastres
  from jsonb_to_recordset(v_priced_items) as line(menu_item_id uuid, item_name text, unit_price_piastres integer, quantity integer);

  return v_order;
end;
$$;

create function public.transition_order_status(
  p_order_id uuid,
  p_expected_status public.order_status,
  p_new_status public.order_status
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff_id uuid := auth.uid();
  v_order public.orders%rowtype;
begin
  if v_staff_id is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true' then
    raise exception using errcode = '42501', message = 'Sign in with a permanent staff account to update an order.';
  end if;

  if p_order_id is null or p_expected_status is null or p_new_status is null then
    raise exception using errcode = '22023', message = 'Provide an order, its expected current status, and a new status.';
  end if;

  select customer_order.* into v_order
  from public.orders as customer_order
  join public.restaurant_staff as staff on staff.restaurant_id = customer_order.restaurant_id
  where customer_order.id = p_order_id and staff.user_id = v_staff_id
  for update of customer_order for key share of staff;

  if not found then
    raise exception using errcode = '42501', message = 'You cannot manage this order.';
  end if;

  if v_order.status <> p_expected_status then
    raise exception using errcode = '23514', message = 'This order status has changed. Reload it before updating.';
  end if;

  update public.orders
  set status = p_new_status, updated_at = greatest(clock_timestamp(), v_order.updated_at + interval '1 microsecond')
  where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;

revoke all on function public.create_order(uuid, jsonb, integer, uuid) from public, anon, authenticated, service_role;
revoke all on function public.transition_order_status(uuid, public.order_status, public.order_status)
  from public, anon, authenticated, service_role;
grant execute on function public.create_order(uuid, jsonb, integer, uuid) to authenticated;
grant execute on function public.transition_order_status(uuid, public.order_status, public.order_status) to authenticated;
