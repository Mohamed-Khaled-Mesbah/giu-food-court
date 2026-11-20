create type public.order_status as enum (
  'pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled'
);

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null,
  symbol text not null,
  accent text not null check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order integer not null default 0 check (sort_order >= 0),
  is_active boolean not null default false,
  is_accepting_orders boolean not null default false,
  check (is_active or not is_accepting_orders)
);

create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  sort_order integer not null default 0 check (sort_order >= 0),
  is_active boolean not null default false,
  unique (restaurant_id, slug),
  unique (id, restaurant_id)
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null,
  category_id uuid not null,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null,
  image_path text,
  price_piastres integer not null check (price_piastres > 0),
  sort_order integer not null default 0 check (sort_order >= 0),
  is_active boolean not null default false,
  is_available boolean not null default false,
  unique (restaurant_id, slug),
  unique (id, restaurant_id),
  foreign key (category_id, restaurant_id) references public.menu_categories (id, restaurant_id)
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.restaurant_staff (
  restaurant_id uuid not null references public.restaurants (id),
  user_id uuid not null references auth.users (id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (restaurant_id, user_id)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id),
  student_id uuid not null references auth.users (id) on delete restrict,
  idempotency_key uuid not null,
  status public.order_status not null default 'pending',
  pickup_minutes integer not null check (pickup_minutes in (15, 30, 45)),
  requested_pickup_at timestamptz not null,
  subtotal_piastres bigint not null check (subtotal_piastres > 0),
  total_piastres bigint generated always as (subtotal_piastres) stored,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  unique (student_id, idempotency_key),
  unique (id, restaurant_id),
  check (requested_pickup_at = created_at + make_interval(mins => pickup_minutes)),
  check (updated_at >= created_at)
);

create table public.order_items (
  order_id uuid not null,
  restaurant_id uuid not null,
  menu_item_id uuid not null,
  item_name text not null check (char_length(btrim(item_name)) between 1 and 120),
  quantity integer not null check (quantity between 1 and 99),
  unit_price_piastres integer not null check (unit_price_piastres > 0),
  line_total_piastres bigint generated always as (unit_price_piastres::bigint * quantity) stored,
  primary key (order_id, menu_item_id),
  foreign key (order_id, restaurant_id) references public.orders (id, restaurant_id),
  foreign key (menu_item_id, restaurant_id) references public.menu_items (id, restaurant_id)
);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  from_status public.order_status,
  to_status public.order_status not null,
  changed_by uuid not null references auth.users (id) on delete restrict,
  changed_at timestamptz not null default clock_timestamp(),
  check (from_status is distinct from to_status)
);

create index menu_items_category_idx on public.menu_items (category_id, restaurant_id);
create index restaurant_staff_user_idx on public.restaurant_staff (user_id, restaurant_id);
create index orders_student_created_idx on public.orders (student_id, created_at desc);
create index orders_restaurant_status_created_idx on public.orders (restaurant_id, status, created_at);
create index order_items_menu_item_idx on public.order_items (menu_item_id, restaurant_id);
create index order_status_history_order_idx on public.order_status_history (order_id, changed_at);
create index order_status_history_actor_idx on public.order_status_history (changed_by);

alter table public.restaurants enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.profiles enable row level security;
alter table public.restaurant_staff enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;

-- Override Supabase's project-specific default grants on these objects only.
revoke all on table public.restaurants, public.menu_categories, public.menu_items,
  public.profiles, public.restaurant_staff, public.orders, public.order_items,
  public.order_status_history from public, anon, authenticated, service_role;
revoke all on type public.order_status from public, anon, authenticated, service_role;
grant usage on type public.order_status to authenticated;

grant select on public.restaurants, public.menu_categories, public.menu_items to anon, authenticated;
grant select on public.profiles, public.restaurant_staff, public.orders, public.order_items,
  public.order_status_history to authenticated;
grant insert (id, display_name), update (display_name) on public.profiles to authenticated;

create policy restaurants_public_catalog on public.restaurants
  for select to anon, authenticated using (is_active);

-- Parent queries inherit RLS, so an unpublished restaurant hides its entire menu.
create policy menu_categories_public_catalog on public.menu_categories
  for select to anon, authenticated using (
    is_active and exists (
      select 1 from public.restaurants as restaurant where restaurant.id = menu_categories.restaurant_id
    )
  );

create policy menu_items_public_catalog on public.menu_items
  for select to anon, authenticated using (
    is_active and exists (
      select 1 from public.menu_categories as category where category.id = menu_items.category_id
    )
  );

create policy profiles_read_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));

create policy profiles_update_own on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Membership is assigned by a trusted database operator. Clients can read their own grants.
create policy restaurant_staff_read_own on public.restaurant_staff
  for select to authenticated using (user_id = (select auth.uid()));

create policy orders_read_buyer_or_staff on public.orders
  for select to authenticated using (
    coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true'
    and (
      student_id = (select auth.uid()) or exists (
        select 1
        from public.restaurant_staff as staff
        where staff.restaurant_id = orders.restaurant_id and staff.user_id = (select auth.uid())
      )
    )
  );

-- The parent order policy also governs its lines and status history.
create policy order_items_read_visible_order on public.order_items
  for select to authenticated using (
    exists (select 1 from public.orders as customer_order where customer_order.id = order_items.order_id)
  );

create policy order_status_history_read_visible_order on public.order_status_history
  for select to authenticated using (
    exists (select 1 from public.orders as customer_order where customer_order.id = order_status_history.order_id)
  );
