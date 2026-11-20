-- Run in the development SQL Editor before applying either dashboard migration.
-- This query only reads PostgreSQL catalogs. Every check should return true.
with objects as (
  select to_regclass('public.orders') as orders,
    to_regclass('realtime.messages') as messages,
    to_regprocedure('public.create_order(uuid,jsonb,integer,uuid)') as create_order,
    to_regprocedure('public.transition_order_status(uuid,public.order_status,public.order_status)') as old_transition,
    to_regprocedure('food_court_private.record_order_status()') as record_status,
    to_regprocedure('realtime.topic()') as realtime_topic,
    to_regprocedure('realtime.send(jsonb,text,text,boolean)') as realtime_send
), protected_tables(table_id) as (
  values (to_regclass('public.orders')), (to_regclass('public.order_items')),
    (to_regclass('public.order_status_history')), (to_regclass('public.restaurant_staff'))
), checks(label, ok) as (
  select 'Existing checkout RPC, legacy RPC, and active order audit trigger',
    has_function_privilege('authenticated', create_order, 'EXECUTE')
    and old_transition is not null
    and exists (
      select 1 from pg_catalog.pg_trigger
      where tgrelid = orders and tgfoid = record_status and tgname = 'record_order_status'
        and tgenabled in ('O', 'A') and not tgisinternal
    ) from objects
  union all
  select 'Existing catalog policy and Auth functions',
    exists (
      select 1 from pg_catalog.pg_policies
      where schemaname = 'public' and tablename = 'menu_categories' and policyname = 'menu_categories_public_catalog'
    ) and to_regprocedure('auth.uid()') is not null and to_regprocedure('auth.jwt()') is not null
  union all
  select 'RLS protects order and membership tables, and client roles cannot write to them',
    not exists (
      select 1 from protected_tables as protected
      cross join (values ('anon'), ('authenticated')) as client(role_name)
      left join pg_catalog.pg_class as relation on relation.oid = protected.table_id
      where not coalesce(relation.relrowsecurity, false)
        or has_any_column_privilege(client.role_name, protected.table_id, 'INSERT, UPDATE')
        or has_table_privilege(client.role_name, protected.table_id, 'DELETE, TRUNCATE, TRIGGER')
    ) and not exists (
      select 1 from pg_catalog.pg_roles where rolname in ('anon', 'authenticated') and (rolbypassrls or rolsuper)
    )
  union all
  select 'Managed Realtime table has RLS enabled',
    exists (
      select 1 from pg_catalog.pg_class
      where oid = messages and relrowsecurity
    ) from objects
  union all
  select 'Realtime authorization grants and publisher function',
    has_schema_privilege('authenticated', to_regnamespace('realtime'), 'USAGE')
    and has_table_privilege('authenticated', messages, 'SELECT')
    and has_function_privilege('authenticated', realtime_topic, 'EXECUTE')
    and has_schema_privilege(current_user, to_regnamespace('realtime'), 'USAGE')
    and has_table_privilege(current_user, messages, 'INSERT')
    and has_function_privilege(current_user, realtime_send, 'EXECUTE')
  from objects
)
select label as check_name, coalesce(ok, false) as ready from checks order by label;
