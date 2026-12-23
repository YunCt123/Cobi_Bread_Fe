import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPortalInventoryFilterLink,
  buildPortalOrdersFilterLink,
  mapOrderStatusToTabGroup,
  parseInventoryTabParam,
} from '@/utils/portalDeepLinks';

test('mapOrderStatusToTabGroup maps raw order statuses and tab groups safely', () => {
  assert.equal(mapOrderStatusToTabGroup('PENDING'), 'PENDING_GROUP');
  assert.equal(mapOrderStatusToTabGroup('CONFIRMED'), 'PREPARING_GROUP');
  assert.equal(mapOrderStatusToTabGroup('PROCESSING'), 'PREPARING_GROUP');
  assert.equal(mapOrderStatusToTabGroup('SHIPPING'), 'SHIPPING_GROUP');
  assert.equal(mapOrderStatusToTabGroup('DELIVERED'), 'COMPLETED_GROUP');
  assert.equal(mapOrderStatusToTabGroup('CANCELLED'), 'CANCELLED_GROUP');
  assert.equal(mapOrderStatusToTabGroup('PENDING_GROUP'), 'PENDING_GROUP');
  assert.equal(mapOrderStatusToTabGroup('UNKNOWN'), 'ALL');
});

test('buildPortalOrdersFilterLink builds query strings for dashboard KPI drill-downs', () => {
  assert.equal(
    buildPortalOrdersFilterLink('ADMIN', {
      status: 'PENDING',
      source: 'B2B',
      branchId: 'branch-1',
    }),
    '/admin/orders?tab=PENDING_GROUP&source=B2B&branchId=branch-1'
  );
  assert.equal(
    buildPortalOrdersFilterLink('MANAGER', { tab: 'SHIPPING_GROUP' }),
    '/manager/orders?tab=SHIPPING_GROUP'
  );
  assert.equal(
    buildPortalOrdersFilterLink('ADMIN', { branchId: 'all' }),
    '/admin/orders'
  );
});

test('buildPortalInventoryFilterLink and parseInventoryTabParam handle FEFO tabs', () => {
  assert.equal(
    buildPortalInventoryFilterLink('ADMIN', { tab: 'NEAR_EXPIRY', branchId: 'branch-2' }),
    '/admin/inventory?tab=NEAR_EXPIRY&branchId=branch-2'
  );
  assert.equal(
    buildPortalInventoryFilterLink('MANAGER', { tab: 'EXPIRED' }),
    '/manager/inventory?tab=EXPIRED'
  );
  assert.equal(parseInventoryTabParam('EXPIRED'), 'EXPIRED');
  assert.equal(parseInventoryTabParam('NEAR_EXPIRY'), 'NEAR_EXPIRY');
  assert.equal(parseInventoryTabParam('INVALID'), 'ALL');
});
