alter table public.orders
  add column estimated_preparation_minutes smallint
    check (estimated_preparation_minutes between 1 and 240),
  add column rejection_reason text
    check (rejection_reason is null or (
      status = 'cancelled' and char_length(btrim(rejection_reason)) between 1 and 250
    ));

-- Staff also need to identify orders at a restaurant temporarily hidden from the catalog.
create policy restaurants_read_assigned_staff on public.restaurants
  for select to authenticated using (
    coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true'
    and exists (
      select 1 from public.restaurant_staff as staff
      where staff.restaurant_id = restaurants.id and staff.user_id = (select auth.uid())
    )
  );

alter policy menu_categories_public_catalog on public.menu_categories using (
  is_active and exists (
    select 1 from public.restaurants as restaurant
    where restaurant.id = menu_categories.restaurant_id and restaurant.is_active
  )
);

create function public.manage_order(
  p_order_id uuid,
  p_expected_updated_at timestamptz,
  p_new_status public.order_status,
  p_preparation_minutes integer default null,
  p_rejection_reason text default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_updated_at timestamptz;
  v_reason text := btrim(p_rejection_reason);
begin
  if v_staff_id is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true' then
    raise exception using errcode = '42501', message = 'Sign in with a permanent staff account to manage orders.';
  end if;

  if p_order_id is null or p_expected_updated_at is null or p_new_status is null then
    raise exception using errcode = '22023', message = 'Provide the order, its last update time, and the desired status.';
  end if;

  select customer_order.* into v_order
  from public.orders as customer_order
  join public.restaurant_staff as staff on staff.restaurant_id = customer_order.restaurant_id
  where customer_order.id = p_order_id and staff.user_id = v_staff_id
  for update of customer_order for key share of staff;

  if not found then
    raise exception using errcode = '42501', message = 'You cannot manage this order.';
  end if;

  if v_order.updated_at <> p_expected_updated_at then
    raise exception using errcode = '40001', message = 'This order changed. Refresh it before trying again.';
  end if;

  v_updated_at := greatest(clock_timestamp(), v_order.updated_at + interval '1 microsecond');

  if p_new_status = v_order.status then
    if v_order.status not in ('accepted', 'preparing') or p_preparation_minutes is null
       or p_preparation_minutes not between 1 and 240 or p_rejection_reason is not null
       or p_preparation_minutes is not distinct from v_order.estimated_preparation_minutes then
      raise exception using errcode = '22023', message = 'Enter a different preparation estimate for an accepted or preparing order.';
    end if;

    update public.orders set estimated_preparation_minutes = p_preparation_minutes, updated_at = v_updated_at
      where id = v_order.id returning * into v_order;
    return v_order;
  end if;

  if p_new_status = 'accepted' then
    if p_preparation_minutes is null or p_preparation_minutes not between 1 and 240 then
      raise exception using errcode = '22023', message = 'Choose a preparation estimate from 1 to 240 minutes.';
    end if;
  elsif p_preparation_minutes is not null then
    raise exception using errcode = '22023', message = 'Preparation time can only be set on acceptance or an estimate update.';
  end if;

  if v_order.status = 'pending' and p_new_status = 'cancelled' then
    if v_reason is null or char_length(v_reason) not between 1 and 250 or v_reason !~ '[^[:space:]]' then
      raise exception using errcode = '22023', message = 'Enter a rejection reason of up to 250 characters.';
    end if;
  elsif p_rejection_reason is not null then
    raise exception using errcode = '22023', message = 'A rejection reason is only valid when rejecting a pending order.';
  end if;

  -- The existing trigger enforces the status graph and records the transition in history.
  update public.orders
    set status = p_new_status,
        estimated_preparation_minutes = coalesce(p_preparation_minutes, v_order.estimated_preparation_minutes),
        rejection_reason = v_reason,
        updated_at = v_updated_at
    where id = v_order.id returning * into v_order;

  return v_order;
end;
$$;

-- The original RPC cannot enforce the new acceptance and rejection fields.
revoke all on function public.transition_order_status(uuid, public.order_status, public.order_status)
  from public, anon, authenticated, service_role;
revoke all on function public.manage_order(uuid, timestamptz, public.order_status, integer, text)
  from public, anon, authenticated, service_role;
grant execute on function public.manage_order(uuid, timestamptz, public.order_status, integer, text)
  to authenticated;
