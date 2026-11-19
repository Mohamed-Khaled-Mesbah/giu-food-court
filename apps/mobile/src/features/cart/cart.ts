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
  | { type: 'increase' | 'decrease' | 'remove'; itemId: string };

export function cartReducer(cart: Cart, action: CartAction): Cart {
  switch (action.type) {
    case 'add': {
      if (cart && cart.restaurant.id !== action.restaurant.id) return cart;

      const lines = cart?.lines ?? [];
      const existingLine = lines.find(({ item }) => item.id === action.item.id);
      return {
        restaurant: action.restaurant,
        lines: existingLine
          ? lines.map((line) => line === existingLine
            ? { ...line, quantity: line.quantity + action.quantity }
            : line)
          : [...lines, { item: action.item, quantity: action.quantity }],
      };
    }
    case 'replace':
      return { restaurant: action.restaurant, lines: [{ item: action.item, quantity: action.quantity }] };
    case 'increase':
    case 'decrease':
    case 'remove': {
      if (!cart) return cart;

      const lines = cart.lines.flatMap((line) => {
        if (line.item.id !== action.itemId) return [line];
        if (action.type === 'remove' || (action.type === 'decrease' && line.quantity === 1)) return [];

        return [{ ...line, quantity: line.quantity + (action.type === 'increase' ? 1 : -1) }];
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

  // The mock pickup flow has no additional fees.
  return { itemCount, subtotal, total: subtotal };
}

const egpAmount = new Intl.NumberFormat('en-EG', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatEgp(piastres: number) {
  return `EGP ${egpAmount.format(piastres / 100)}`;
}
