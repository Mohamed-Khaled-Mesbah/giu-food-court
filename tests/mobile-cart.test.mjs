import assert from 'node:assert/strict';
import test from 'node:test';

import { cartReducer, formatEgp, getCartTotals, MAX_ITEM_QUANTITY } from '../apps/mobile/src/features/cart/cart.ts';

const grill = {
  id: 'f1000000-0000-4000-8000-000000000001',
  name: 'Courtyard Grill',
  description: 'Grilled wraps',
  symbol: '🌯',
  accent: '#F9E2CB',
  isAcceptingOrders: true,
};

const cafe = {
  id: 'f1000000-0000-4000-8000-000000000003',
  name: 'Study Break Café',
  description: 'Coffee and pastries',
  symbol: '☕',
  accent: '#F4E3D5',
  isAcceptingOrders: true,
};

const shawarma = {
  id: 'f3000000-0000-4000-8000-000000000001',
  name: 'Chicken Shawarma Wrap',
  description: 'Spiced chicken wrap',
  pricePiastres: 12500,
  isAvailable: true,
};

const fries = {
  id: 'f3000000-0000-4000-8000-000000000003',
  name: 'Paprika Fries',
  description: 'Golden fries',
  pricePiastres: 4750,
  isAvailable: true,
};

const latte = {
  id: 'f3000000-0000-4000-8000-000000000007',
  name: 'Iced Latte',
  description: 'Double espresso over milk',
  pricePiastres: 8500,
  isAvailable: true,
};

test('cartReducer adds items, merges quantities, and clamps at MAX_ITEM_QUANTITY', () => {
  let cart = cartReducer(null, { type: 'add', restaurant: grill, item: shawarma, quantity: 2 });
  cart = cartReducer(cart, { type: 'add', restaurant: grill, item: fries, quantity: 1 });
  cart = cartReducer(cart, { type: 'add', restaurant: grill, item: shawarma, quantity: 3 });

  assert.equal(cart?.restaurant.id, grill.id);
  assert.equal(cart?.lines.length, 2);
  assert.equal(cart?.lines[0].quantity, 5);
  assert.equal(cart?.lines[1].quantity, 1);

  const clamped = cartReducer(cart, { type: 'add', restaurant: grill, item: shawarma, quantity: 200 });
  assert.equal(clamped?.lines[0].quantity, MAX_ITEM_QUANTITY);

  const stillClamped = cartReducer(clamped, { type: 'increase', itemId: shawarma.id });
  assert.equal(stillClamped?.lines[0].quantity, MAX_ITEM_QUANTITY);
});

test('cartReducer preserves single-restaurant invariant unless replaced', () => {
  const initial = cartReducer(null, { type: 'add', restaurant: grill, item: shawarma, quantity: 1 });
  const ignored = cartReducer(initial, { type: 'add', restaurant: cafe, item: latte, quantity: 2 });
  assert.deepEqual(ignored, initial);

  const replaced = cartReducer(initial, { type: 'replace', restaurant: cafe, item: latte, quantity: 2 });
  assert.equal(replaced?.restaurant.id, cafe.id);
  assert.equal(replaced?.lines.length, 1);
  assert.equal(replaced?.lines[0].item.id, latte.id);
  assert.equal(replaced?.lines[0].quantity, 2);
});

test('cartReducer decreases, removes, clears, and computes totals and EGP formatting', () => {
  let cart = cartReducer(null, { type: 'add', restaurant: grill, item: shawarma, quantity: 2 });
  cart = cartReducer(cart, { type: 'add', restaurant: grill, item: fries, quantity: 1 });

  assert.deepEqual(getCartTotals(cart), { itemCount: 3, subtotal: 29750, total: 29750 });
  assert.equal(formatEgp(29750), 'EGP 297.50');
  assert.equal(formatEgp(12500), 'EGP 125.00');

  cart = cartReducer(cart, { type: 'decrease', itemId: fries.id });
  assert.equal(cart?.lines.length, 1);

  cart = cartReducer(cart, { type: 'remove', itemId: shawarma.id });
  assert.equal(cart, null);
  assert.deepEqual(getCartTotals(cart), { itemCount: 0, subtotal: 0, total: 0 });
});
