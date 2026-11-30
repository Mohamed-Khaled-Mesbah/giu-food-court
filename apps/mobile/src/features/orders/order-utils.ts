import type { Cart } from '../cart/cart';

export type PickupMinutes = 15 | 30 | 45;

export const statusLabels = {
  pending: 'Pending Restaurant Acceptance',
  accepted: 'Accepted',
  preparing: 'Preparing',
  ready: 'Ready for pickup',
  completed: 'Completed',
  cancelled: 'Cancelled',
} as const;

export type OrderStatus = keyof typeof statusLabels;

export type SavedOrder = {
  id: string;
  restaurantName: string;
  status: OrderStatus;
  totalPiastres: number;
  createdAt: string;
  requestedPickupAt: string;
  estimatedPreparationMinutes: number | null;
  rejectionReason: string | null;
  items: { id: string; name: string; quantity: number; totalPiastres: number }[];
};

export const uuidPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function validateOrder(cart: Cart, pickup: PickupMinutes | null) {
  if (!cart?.lines.length) return 'Add food to your cart before placing an order.';
  if (!cart.restaurant.isAcceptingOrders) return 'This restaurant is not accepting orders right now.';
  if (pickup !== 15 && pickup !== 30 && pickup !== 45) return 'Choose a pickup time.';
  if (cart.lines.length > 30) return 'An order can contain up to 30 different items.';
  if (!uuidPattern.test(cart.restaurant.id) || cart.lines.some(({ item }) => !uuidPattern.test(item.id))) {
    return 'Reopen the restaurant menu and add the items again.';
  }
  if (new Set(cart.lines.map(({ item }) => item.id)).size !== cart.lines.length) {
    return 'Review your cart so that each item appears only once.';
  }
  if (cart.lines.some(({ quantity }) => !Number.isInteger(quantity) || quantity < 1 || quantity > 99)) {
    return 'Use a quantity between 1 and 99 for each item.';
  }
  return null;
}

export function orderStatusLabel(status: OrderStatus, rejectionReason?: string | null) {
  return status === 'cancelled' && rejectionReason ? 'Rejected' : statusLabels[status];
}

export function isActiveOrderStatus(status: OrderStatus) {
  return status === 'pending' || status === 'accepted' || status === 'preparing' || status === 'ready';
}

export function formatOrderCode(orderId: string) {
  return `#${orderId.slice(0, 8).toUpperCase()}`;
}

const campusDateTime = new Intl.DateTimeFormat('en-EG', {
  year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo',
});

export function formatCampusDateTime(timestamp: string) {
  return campusDateTime.format(new Date(timestamp));
}
