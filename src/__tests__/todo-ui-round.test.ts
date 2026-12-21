import test from 'node:test';
import assert from 'node:assert/strict';
import { SEARCH_DEBOUNCE_MS } from '@/hooks/useDebounce';
import {
  buildPortalBatchLink,
  buildPortalOrderLink,
  buildPortalProductLink,
  buildPortalRfqLink,
} from '@/utils/portalDeepLinks';
import { findSimilarKeywords } from '@/utils/searchSuggestions';

test('SEARCH_DEBOUNCE_MS is locked at 400ms across the app', () => {
  assert.equal(SEARCH_DEBOUNCE_MS, 400);
});

test('portalDeepLinks routes every role accurately including STAFF isolation', () => {
  assert.equal(
    buildPortalOrderLink('ADMIN', 'CB-001'),
    '/admin/orders?highlight=CB-001'
  );
  assert.equal(
    buildPortalOrderLink('MANAGER', 'CB 002'),
    '/manager/orders?highlight=CB%20002'
  );
  assert.equal(
    buildPortalOrderLink('STAFF', 'CB-003'),
    '/staff/orders?highlight=CB-003'
  );
  assert.doesNotMatch(buildPortalOrderLink('STAFF', 'CB-003'), /manager/);

  assert.equal(
    buildPortalBatchLink('ADMIN', 'LOT-1'),
    '/admin/inventory?highlight=LOT-1'
  );
  assert.equal(
    buildPortalBatchLink('MANAGER', 'LOT-2'),
    '/manager/inventory?highlight=LOT-2'
  );
  assert.equal(buildPortalBatchLink('STAFF', 'LOT-3'), '/staff/stock-reports');
  assert.equal(
    buildPortalProductLink('CB-SKU-01'),
    '/admin/products?highlight=CB-SKU-01'
  );
  assert.equal(
    buildPortalRfqLink('RFQ-2026-01'),
    '/admin/b2b-rfq?highlight=RFQ-2026-01'
  );
});

test('findSimilarKeywords suggests close catalog matches without diacritics', () => {
  const catalog = [
    'Bánh Mì Shokupan Sữa',
    'Croissant Bơ Pháp',
    'Pocket Toast Phô Mai',
    'Bánh Mì Brioche',
    'Bánh Mì Sourdough',
  ];

  // Typo close to Shokupan
  const hits1 = findSimilarKeywords('shokupn', catalog, 3);
  assert.ok(hits1.length >= 1);
  assert.match(hits1[0], /Shokupan/i);

  // Diacritic-insensitive partial match
  const hits2 = findSimilarKeywords('pho mai', catalog, 3);
  assert.ok(hits2.some((h) => h.includes('Phô Mai')));

  // Too short or no close match
  assert.deepEqual(findSimilarKeywords('a', catalog), []);
  assert.deepEqual(findSimilarKeywords('zzzzzzzzz', catalog), []);
});
