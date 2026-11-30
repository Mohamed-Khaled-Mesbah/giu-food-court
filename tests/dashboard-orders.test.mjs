import assert from 'node:assert/strict';
import test from 'node:test';

import {
  countOrderItems,
  formatEgp,
  formatOrderCode,
  matchesOrderSearch,
  statusLabel,
} from '../apps/dashboard/src/lib/order-types.ts';

const sampleOrder = {
  id: '9f8e7d6c-1111-4000-8000-000000000001',
  status: 'pending',
  created_at: '2026-11-30T10:00:00.000Z',
  updated_at: '2026-11-30T10:00:00.000Z',
  requested_pickup_at: '2026-11-30T10:30:00.000Z',
  total_piastres: 29750,
  estimated_preparation_minutes: null,
  rejection_reason: null,
  order_items: [
    { menu_item_id: 'f3000000-0000-4000-8000-000000000001', item_name: 'Chicken Shawarma Wrap', quantity: 2, unit_price_piastres: 12500, line_total_piastres: 25000 },
    { menu_item_id: 'f3000000-0000-4000-8000-000000000003', item_name: 'Paprika Fries', quantity: 1, unit_price_piastres: 4750, line_total_piastres: 4750 },
  ],
  order_status_history: [],
};

test('dashboard order helpers format codes, currency, item counts, and status labels', () => {
  assert.equal(formatOrderCode(sampleOrder.id), '#9F8E7D6C');
  assert.equal(countOrderItems(sampleOrder), 3);
  assert.equal(formatEgp(29750), 'EGP 297.50');
  assert.equal(statusLabel('ready'), 'Ready for pickup');
  assert.equal(statusLabel('cancelled', 'Out of stock'), 'Rejected');
  assert.equal(statusLabel('cancelled', null), 'Cancelled');
});

test('matchesOrderSearch matches by pickup code, UUID prefix, and item name', () => {
  assert.equal(matchesOrderSearch(sampleOrder, ''), true);
  assert.equal(matchesOrderSearch(sampleOrder, '#9f8e7d6c'), true);
  assert.equal(matchesOrderSearch(sampleOrder, '9F8E'), true);
  assert.equal(matchesOrderSearch(sampleOrder, 'shawarma'), true);
  assert.equal(matchesOrderSearch(sampleOrder, 'FRIES'), true);
  assert.equal(matchesOrderSearch(sampleOrder, 'croissant'), false);
});
