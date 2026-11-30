import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';

import { secureStorage } from '../../lib/secure-storage';
import { getSupabaseClient } from '../../lib/supabase';
import type { Cart } from '../cart/cart';
import {
  formatCampusDateTime,
  formatOrderCode,
  isActiveOrderStatus,
  orderStatusLabel,
  uuidPattern,
  validateOrder,
} from './order-utils';
import type { OrderStatus, PickupMinutes, SavedOrder } from './order-utils';

export { formatCampusDateTime, formatOrderCode, isActiveOrderStatus, orderStatusLabel, validateOrder };
export type { OrderStatus, PickupMinutes, SavedOrder };

type OrderRow = {
  id: string;
  status: OrderStatus;
  total_piastres: number;
  created_at: string;
  requested_pickup_at: string;
  estimated_preparation_minutes?: number | null;
  rejection_reason?: string | null;
  restaurants: { name: string } | null;
  order_items: {
    menu_item_id: string;
    item_name: string;
    quantity: number;
    line_total_piastres: number;
  }[];
};

export type OrderAttempt = { storageKey: string; idempotencyKey: string };

const orderColumns = 'id,status,total_piastres,created_at,requested_pickup_at,restaurants(name),order_items(menu_item_id,item_name,quantity,line_total_piastres)';

function mapOrder(row: OrderRow, fallbackName = 'Restaurant unavailable'): SavedOrder {
  return {
    id: row.id,
    restaurantName: row.restaurants?.name ?? fallbackName,
    status: row.status,
    totalPiastres: row.total_piastres,
    createdAt: row.created_at,
    requestedPickupAt: row.requested_pickup_at,
    estimatedPreparationMinutes: row.estimated_preparation_minutes ?? null,
    rejectionReason: row.rejection_reason ?? null,
    items: row.order_items.map((line) => ({
      id: line.menu_item_id,
      name: line.item_name,
      quantity: line.quantity,
      totalPiastres: line.line_total_piastres,
    })),
  };
}

export async function listStudentOrders(studentId: string, signal: AbortSignal): Promise<SavedOrder[]> {
  const client = getSupabaseClient();
  const query = (fields: string) => client.from('orders').select(fields)
    .eq('student_id', studentId).order('created_at', { ascending: false }).order('id')
    .abortSignal(signal).retry(false).overrideTypes<OrderRow[], { merge: false }>();

  let result = await query(`${orderColumns},estimated_preparation_minutes,rejection_reason`);
  if (result.error && ['42703', 'PGRST204'].includes(result.error.code) && !signal.aborted) {
    result = await query(orderColumns);
  }
  if (result.error) throw result.error;
  return result.data.map((order) => mapOrder(order));
}

export async function acknowledgeOrder(attempt: OrderAttempt) {
  const current = await secureStorage.getItem(attempt.storageKey);
  if (current === attempt.idempotencyKey) await secureStorage.removeItem(attempt.storageKey);
}

export async function placeStudentOrder(studentId: string, cart: NonNullable<Cart>, pickup: PickupMinutes) {
  const invalid = validateOrder(cart, pickup);
  if (invalid) throw new Error(invalid);

  const client = getSupabaseClient();
  const { data, error: sessionError } = await client.auth.getSession();
  if (sessionError || data.session?.user.id !== studentId || data.session.user.is_anonymous) {
    throw new Error('Sign in with your student account to place the order.');
  }

  const items = cart.lines.map(({ item, quantity }) => ({ menu_item_id: item.id, quantity }))
    .sort((a, b) => a.menu_item_id.localeCompare(b.menu_item_id));
  const fingerprint = await digestStringAsync(CryptoDigestAlgorithm.SHA256, JSON.stringify([cart.restaurant.id, pickup, items]));
  const storageKey = `giu.order.v1.${studentId}.${fingerprint}`;
  const existingKey = await secureStorage.getItem(storageKey);
  const idempotencyKey = existingKey ?? randomUUID();
  if (!existingKey) await secureStorage.setItem(storageKey, idempotencyKey);
  const attempt = { storageKey, idempotencyKey };

  const result = await client.rpc('create_order', {
    p_restaurant_id: cart.restaurant.id,
    p_items: items,
    p_pickup_minutes: pickup,
    p_idempotency_key: idempotencyKey,
  }).select('id').single().retry(false).overrideTypes<{ id: string }, { merge: false }>();

  if (result.error) {
    if (result.error.code === '22023') {
      await acknowledgeOrder(attempt).catch(() => undefined);
      throw new Error(result.error.message);
    }
    if (result.error.code === 'PGRST202') throw new Error('Order submission is unavailable. The Supabase order workflow may need to be deployed.');
    if (result.status === 401 || result.status === 403) throw new Error('Your account could not submit the order. Sign in again and retry the same checkout.');
    throw new Error('Couldn’t confirm your order. Try this same checkout again or check My Orders before changing the cart.');
  }
  if (!result.data?.id || !uuidPattern.test(result.data.id)) {
    throw new Error('Couldn’t verify the order reference. Retry this checkout or check My Orders.');
  }

  const saved = await client.from('orders').select(orderColumns)
    .eq('id', result.data.id).eq('student_id', studentId).single().retry(false)
    .overrideTypes<OrderRow, { merge: false }>();
  if (saved.error || !saved.data?.order_items.length) {
    throw new Error('The order was saved, but its details didn’t load. Retry this checkout or check My Orders.');
  }

  return { order: mapOrder(saved.data, cart.restaurant.name), attempt };
}
