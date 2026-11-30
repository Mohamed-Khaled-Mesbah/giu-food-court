export const orderStatuses = ['pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled'] as const;
export type OrderStatus = (typeof orderStatuses)[number];

export type StaffRestaurant = { id: string; name: string };

export type DashboardOrder = {
  id: string;
  status: OrderStatus;
  created_at: string;
  updated_at: string;
  requested_pickup_at: string;
  total_piastres: number;
  estimated_preparation_minutes: number | null;
  rejection_reason: string | null;
  order_items: { menu_item_id: string; item_name: string; quantity: number; unit_price_piastres: number; line_total_piastres: number }[];
  order_status_history: { id: string; from_status: OrderStatus | null; to_status: OrderStatus; changed_at: string }[];
};

const labels: Record<OrderStatus, string> = {
  pending: 'Pending', accepted: 'Accepted', preparing: 'Preparing', ready: 'Ready for pickup', completed: 'Completed', cancelled: 'Cancelled',
};

export function statusLabel(status: OrderStatus, rejectionReason?: string | null) {
  return status === 'cancelled' && rejectionReason ? 'Rejected' : labels[status];
}

export function formatOrderCode(orderId: string) {
  return `#${orderId.slice(0, 8).toUpperCase()}`;
}

export function countOrderItems(order: Pick<DashboardOrder, 'order_items'>) {
  return order.order_items.reduce((sum, line) => sum + line.quantity, 0);
}

export function matchesOrderSearch(order: DashboardOrder, rawQuery: string) {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  const normalizedCode = query.startsWith('#') ? query.slice(1) : query;
  if (order.id.toLowerCase().includes(normalizedCode)) return true;
  return order.order_items.some((line) => line.item_name.toLowerCase().includes(query));
}

const egpPounds = new Intl.NumberFormat('en-EG');
const campusTime = new Intl.DateTimeFormat('en-EG', {
  timeZone: 'Africa/Cairo', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

export function formatEgp(piastres: number) {
  const cents = Math.abs(piastres % 100).toString().padStart(2, '0');
  return `EGP ${egpPounds.format(Math.trunc(piastres / 100))}.${cents}`;
}

export function formatTime(timestamp: string) {
  return campusTime.format(new Date(timestamp));
}
