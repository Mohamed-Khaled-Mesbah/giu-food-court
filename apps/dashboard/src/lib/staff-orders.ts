import { isAuthSessionMissingError } from '@supabase/supabase-js';

import type { DashboardOrder, OrderStatus, StaffRestaurant } from './order-types';
import { staffSupabase } from './supabase/server';

export async function getStaffAccess() {
  const client = await staffSupabase();
  const { data: { user }, error } = await client.auth.getUser();
  if (error && !isAuthSessionMissingError(error) && error.status !== 401 && error.status !== 403) throw error;
  if (!user || user.is_anonymous) return { kind: 'guest' } as const;

  const assignments = await client.from('restaurant_staff').select('restaurant_id,restaurants(name)')
    .eq('user_id', user.id).order('restaurant_id').retry(false)
    .overrideTypes<{ restaurant_id: string; restaurants: { name: string } | null }[], { merge: false }>();

  if (assignments.error) throw assignments.error;
  const restaurants: StaffRestaurant[] = assignments.data.map(({ restaurant_id, restaurants }) => ({
    id: restaurant_id,
    name: restaurants?.name ?? 'Restaurant ' + restaurant_id.slice(0, 8),
  })).sort((a, b) => a.name.localeCompare(b.name));

  return { kind: 'user', user, client, restaurants } as const;
}

export const orderWorkflowMissing = 'Apply the restaurant order management migration to the development project to load this queue.';

export async function readRestaurantOrders(client: Awaited<ReturnType<typeof staffSupabase>>, restaurantId: string) {
  const fields = 'id,status,created_at,updated_at,requested_pickup_at,total_piastres,estimated_preparation_minutes,rejection_reason,order_items(menu_item_id,item_name,quantity,unit_price_piastres,line_total_piastres),order_status_history(id,from_status,to_status,changed_at)';
  function query(statuses: OrderStatus[], limit?: number) {
    const request = client.from('orders').select(fields).eq('restaurant_id', restaurantId).in('status', statuses)
      .order('created_at', { ascending: false }).order('id')
      .order('changed_at', { referencedTable: 'order_status_history' }).retry(false);
    return (limit ? request.limit(limit) : request).overrideTypes<DashboardOrder[], { merge: false }>();
  }

  const responses = await Promise.all([
    query(['pending', 'accepted', 'preparing', 'ready']),
    query(['completed', 'cancelled'], 30),
  ]);
  for (const response of responses) if (response.error) throw response.error;
  return responses.flatMap((response) => response.data ?? []);
}

export function staffReadError(error: unknown) {
  if (typeof error === 'object' && error !== null && 'code' in error && (error.code === '42703' || error.code === 'PGRST204')) {
    return orderWorkflowMissing;
  }
  return 'Couldn’t load the pickup queue. Try refreshing.';
}
