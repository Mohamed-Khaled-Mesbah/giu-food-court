import assert from 'node:assert/strict';
import test from 'node:test';

import {
  formatOrderCode,
  isActiveOrderStatus,
  orderStatusLabel,
  validateOrder,
} from '../apps/mobile/src/features/orders/order-utils.ts';

const validRestaurant = {
  id: 'f1000000-0000-4000-8000-000000000001',
  name: 'Courtyard Grill',
  description: 'Grilled wraps',
  symbol: '🌯',
  accent: '#F9E2CB',
  isAcceptingOrders: true,
};

const validItem = {
  id: 'f3000000-0000-4000-8000-000000000001',
  name: 'Chicken Shawarma Wrap',
  description: 'Grilled spiced chicken',
  pricePiastres: 12500,
  isAvailable: true,
};

test('validateOrder accepts valid checkout carts and rejects invalid states', () => {
  const validCart = { restaurant: validRestaurant, lines: [{ item: validItem, quantity: 2 }] };
  assert.equal(validateOrder(validCart, 30), null);

  assert.match(validateOrder(null, 30) ?? '', /Add food/);
  assert.match(validateOrder({ ...validCart, restaurant: { ...validRestaurant, isAcceptingOrders: false } }, 30) ?? '', /not accepting orders/);
  assert.match(validateOrder(validCart, null) ?? '', /pickup time/);
  assert.match(validateOrder({ ...validCart, lines: [{ item: validItem, quantity: 0 }] }, 15) ?? '', /between 1 and 99/);
  assert.match(validateOrder({ ...validCart, lines: [{ item: validItem, quantity: 100 }] }, 15) ?? '', /between 1 and 99/);
  assert.match(
    validateOrder({ ...validCart, lines: [{ item: validItem, quantity: 1 }, { item: validItem, quantity: 2 }] }, 15) ?? '',
    /only once/,
  );
  assert.match(
    validateOrder({ ...validCart, restaurant: { ...validRestaurant, id: 'not-a-uuid' } }, 15) ?? '',
    /Reopen the restaurant menu/,
  );
});

test('orderStatusLabel, isActiveOrderStatus, and formatOrderCode match app workflow', () => {
  assert.equal(orderStatusLabel('pending'), 'Pending Restaurant Acceptance');
  assert.equal(orderStatusLabel('cancelled', null), 'Cancelled');
  assert.equal(orderStatusLabel('cancelled', 'Sold out'), 'Rejected');

  assert.equal(isActiveOrderStatus('pending'), true);
  assert.equal(isActiveOrderStatus('accepted'), true);
  assert.equal(isActiveOrderStatus('preparing'), true);
  assert.equal(isActiveOrderStatus('ready'), true);
  assert.equal(isActiveOrderStatus('completed'), false);
  assert.equal(isActiveOrderStatus('cancelled'), false);

  assert.equal(formatOrderCode('a1b2c3d4-0000-4000-8000-000000000001'), '#A1B2C3D4');
});
