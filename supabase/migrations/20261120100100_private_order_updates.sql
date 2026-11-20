do $$
declare
  v_messages regclass := to_regclass('realtime.messages');
  v_topic regprocedure := to_regprocedure('realtime.topic()');
  v_send regprocedure := to_regprocedure('realtime.send(jsonb,text,text,boolean)');
begin
  if v_messages is null or v_topic is null or v_send is null then
    raise exception using errcode = '55000', message = 'The Supabase Realtime messages table and topic/send functions must be installed.';
  end if;

  if not (select relrowsecurity from pg_catalog.pg_class where oid = v_messages) then
    raise exception using errcode = '55000', message = 'Supabase Realtime messages must have row-level security enabled.';
  end if;

  if not has_schema_privilege('authenticated', 'realtime', 'USAGE')
     or not has_table_privilege('authenticated', v_messages, 'SELECT')
     or not has_function_privilege('authenticated', v_topic, 'EXECUTE')
     or not has_schema_privilege(current_user, 'realtime', 'USAGE')
     or not has_table_privilege(current_user, v_messages, 'INSERT')
     or not has_function_privilege(current_user, v_send, 'EXECUTE') then
    raise exception using errcode = '55000', message = 'The standard Supabase Realtime authorization or publisher privileges are missing.';
  end if;
end;
$$;

-- Restrictive policies still apply when another policy grants broad access.
create policy giu_order_notifications_authenticated_only on realtime.messages
  as restrictive for select to public using (
    not coalesce(topic like any (array['student-orders:%', 'restaurant-orders:%']), false)
    or current_user = 'authenticated'
  );

create policy giu_order_notifications_read_scope on realtime.messages
  as restrictive for select to authenticated using (
    not coalesce(topic like any (array['student-orders:%', 'restaurant-orders:%']), false)
    or (
      extension = 'broadcast'
      and topic = (select realtime.topic())
      and (select auth.uid()) is not null
      and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true'
      and (
        topic = 'student-orders:' || (select auth.uid())::text
        or exists (
          select 1 from public.restaurant_staff as staff
          where staff.user_id = (select auth.uid())
            and messages.topic = 'restaurant-orders:' || staff.restaurant_id::text
        )
      )
    )
  );

create policy giu_order_notifications on realtime.messages
  for select to authenticated using (
    extension = 'broadcast' and topic like any (array['student-orders:%', 'restaurant-orders:%'])
  );

-- Only the database trigger publishes in these namespaces.
create policy giu_order_notifications_deny_client_publish on realtime.messages
  as restrictive for insert to anon, authenticated with check (
    not coalesce(topic like any (array['student-orders:%', 'restaurant-orders:%']), false)
  );

-- The UPDATE condition covers both the existing row and the proposed row.
create policy giu_order_notifications_deny_client_update on realtime.messages
  as restrictive for update to anon, authenticated using (
    not coalesce(topic like any (array['student-orders:%', 'restaurant-orders:%']), false)
  );

create policy giu_order_notifications_deny_client_delete on realtime.messages
  as restrictive for delete to anon, authenticated using (
    not coalesce(topic like any (array['student-orders:%', 'restaurant-orders:%']), false)
  );

create function food_court_private.broadcast_order_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Each client re-reads under its own RLS permissions after receiving this signal.
  perform realtime.send('{}'::jsonb, 'orders_changed', 'restaurant-orders:' || new.restaurant_id::text, true);
  perform realtime.send('{}'::jsonb, 'orders_changed', 'student-orders:' || new.student_id::text, true);
  return null;
exception when others then
  raise warning 'Could not enqueue an order notification (SQLSTATE %)', sqlstate;
  return null;
end;
$$;

revoke all on function food_court_private.broadcast_order_update() from public, anon, authenticated, service_role;

create trigger broadcast_order_update
after insert or update of status, estimated_preparation_minutes on public.orders
for each row execute function food_court_private.broadcast_order_update();
