import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPortalUserLink } from '@/utils/portalDeepLinks';
import {
  getGlobalSearchCapabilities,
  getNextSearchResultIndex,
} from '@/utils/portalGlobalSearch';

test('buildPortalUserLink builds encoded highlight deep-link for admin users', () => {
  assert.equal(
    buildPortalUserLink('khach@cobi.vn'),
    '/admin/users?highlight=khach%40cobi.vn'
  );
});

test('getGlobalSearchCapabilities strictly isolates STAFF and MANAGER from admin-only endpoints', () => {
  assert.deepEqual(getGlobalSearchCapabilities('ADMIN'), {
    orders: true,
    products: true,
    users: true,
  });
  assert.deepEqual(getGlobalSearchCapabilities('MANAGER'), {
    orders: true,
    products: true,
    users: false,
  });
  assert.deepEqual(getGlobalSearchCapabilities('STAFF'), {
    orders: true,
    products: false,
    users: false,
  });
});

test('getNextSearchResultIndex wraps cleanly for ArrowDown and ArrowUp', () => {
  assert.equal(getNextSearchResultIndex(-1, 3, 'down'), 0);
  assert.equal(getNextSearchResultIndex(2, 3, 'down'), 0);
  assert.equal(getNextSearchResultIndex(0, 3, 'up'), 2);
  assert.equal(getNextSearchResultIndex(-1, 3, 'up'), 2);
  assert.equal(getNextSearchResultIndex(0, 0, 'down'), -1);
});
