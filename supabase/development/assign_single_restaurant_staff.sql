-- Run manually in the development SQL Editor after replacing both UUID placeholders.
do $$
declare
  v_user_id uuid := 'REPLACE_WITH_AUTH_USER_UUID';
  v_restaurant_id uuid := 'REPLACE_WITH_RESTAURANT_UUID';
begin
  lock table public.restaurant_staff in share row exclusive mode;

  if not exists (
    select 1 from auth.users
    where id = v_user_id and not is_anonymous and email_confirmed_at is not null
  ) then
    raise exception 'Choose an existing confirmed email test account.';
  end if;

  if not exists (select 1 from public.restaurants where id = v_restaurant_id) then
    raise exception 'The selected restaurant does not exist.';
  end if;

  if exists (
    select 1 from public.restaurant_staff
    where user_id = v_user_id and restaurant_id <> v_restaurant_id
  ) then
    raise exception 'This user already has another restaurant assignment. Choose a different test account.';
  end if;

  insert into public.restaurant_staff (user_id, restaurant_id)
  values (v_user_id, v_restaurant_id)
  on conflict (restaurant_id, user_id) do nothing;
end;
$$;
