import type { MenuItem, Restaurant } from '../restaurants/catalog';

export type CartLine = {
  item: MenuItem;
  quantity: number;
};

export type Cart = {
  restaurant: Restaurant;
  lines: readonly CartLine[];
} | null;

type CartAction =
  | { type: 'add' | 'replace'; restaurant: Restaurant; item: MenuItem; quantity: number }
  | { type: 'increase' | 'decrease' | 'remove'; itemId: string }
  | { type: 'clear' };

export const MAX_ITEM_QUANTITY = 99;

function clampQuantity(quantity: number) {
  return Math.min(MAX_ITEM_QUANTITY, Math.max(1, Math.trunc(quantity)));
}

export function cartReducer(cart: Cart, action: CartAction): Cart {
  switch (action.type) {
    case 'clear':
      return null;
    case 'add': {
      if (cart && cart.restaurant.id !== action.restaurant.id) return cart;

      const quantity = clampQuantity(action.quantity);
      const lines = cart?.lines ?? [];
      const existingLine = lines.find(({ item }) => item.id === action.item.id);
      return {
        restaurant: action.restaurant,
        lines: existingLine
          ? lines.map((line) => line === existingLine
            ? { ...line, quantity: clampQuantity(line.quantity + quantity) }
            : line)
          : [...lines, { item: action.item, quantity }],
      };
    }
    case 'replace':
      return { restaurant: action.restaurant, lines: [{ item: action.item, quantity: clampQuantity(action.quantity) }] };
    case 'increase':
    case 'decrease':
    case 'remove': {
      if (!cart) return cart;

      const lines = cart.lines.flatMap((line) => {
        if (line.item.id !== action.itemId) return [line];
        if (action.type === 'remove' || (action.type === 'decrease' && line.quantity === 1)) return [];

        return [{ ...line, quantity: clampQuantity(line.quantity + (action.type === 'increase' ? 1 : -1)) }];
      });

      return lines.length ? { ...cart, lines } : null;
    }
  }
}

export function getCartTotals(cart: Cart) {
  const { itemCount, subtotal } = (cart?.lines ?? []).reduce(
    (totals, { item, quantity }) => ({
      itemCount: totals.itemCount + quantity,
      subtotal: totals.subtotal + item.pricePiastres * quantity,
    }),
    { itemCount: 0, subtotal: 0 },
  );

  return { itemCount, subtotal, total: subtotal };
}

const egpPounds = new Intl.NumberFormat('en-EG');

export function formatEgp(piastres: number) {
  const wholePounds = Math.trunc(piastres / 100);
  const remainingPiastres = Math.abs(piastres % 100).toString().padStart(2, '0');
  return `EGP ${egpPounds.format(wholePounds)}.${remainingPiastres}`;
}
