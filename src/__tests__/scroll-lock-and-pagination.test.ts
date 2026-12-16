import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPage,
  getPaginationRange,
  getPaginationTokens,
  paginateItems,
} from '@/utils/pagination';
import {
  createScrollLockManager,
  isScrollKey,
  shouldBlockKeydownScroll,
} from '@/utils/scrollLock';

test('clampPage bounds page numbers safely including empty datasets', () => {
  assert.equal(clampPage(0, 5), 1);
  assert.equal(clampPage(-3, 5), 1);
  assert.equal(clampPage(3, 5), 3);
  assert.equal(clampPage(9, 5), 5);
  assert.equal(clampPage(4, 0), 1);
});

test('getPaginationRange returns 0-0 for empty list so UI never shows 1-0', () => {
  const empty = getPaginationRange(0, 1, 10);
  assert.deepEqual(empty, {
    start: 0,
    end: 0,
    totalItems: 0,
    totalPages: 0,
    safePage: 1,
  });

  const singlePage = getPaginationRange(7, 1, 10);
  assert.deepEqual(singlePage, {
    start: 1,
    end: 7,
    totalItems: 7,
    totalPages: 1,
    safePage: 1,
  });

  const clamped = getPaginationRange(15, 4, 10);
  assert.deepEqual(clamped, {
    start: 11,
    end: 15,
    totalItems: 15,
    totalPages: 2,
    safePage: 2,
  });
});

test('paginateItems slices accurately and auto-clamps when dataset shrinks', () => {
  const items = Array.from({ length: 23 }, (_, i) => `row-${i + 1}`);
  const page2 = paginateItems(items, 2, 10);
  assert.equal(page2.safePage, 2);
  assert.equal(page2.totalPages, 3);
  assert.equal(page2.start, 11);
  assert.equal(page2.end, 20);
  assert.equal(page2.items.length, 10);
  assert.equal(page2.items[0], 'row-11');
  assert.equal(page2.items[9], 'row-20');

  // Simulate data shrinking from 23 -> 8 while user was on page 3
  const shrunk = paginateItems(items.slice(0, 8), 3, 10);
  assert.equal(shrunk.safePage, 1);
  assert.equal(shrunk.totalPages, 1);
  assert.equal(shrunk.start, 1);
  assert.equal(shrunk.end, 8);
  assert.equal(shrunk.items.length, 8);
});

test('getPaginationTokens emits ellipsis cleanly for large page counts', () => {
  assert.deepEqual(getPaginationTokens(1, 0), []);
  assert.deepEqual(getPaginationTokens(1, 1), [1]);
  assert.deepEqual(getPaginationTokens(3, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(getPaginationTokens(1, 10), [1, 2, 3, 4, 'ellipsis', 10]);
  assert.deepEqual(getPaginationTokens(5, 10), [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
  assert.deepEqual(getPaginationTokens(10, 10), [1, 'ellipsis', 7, 8, 9, 10]);
});

test('scrollLock manager reference-counts nested overlays, compensates scrollbar width, and restores original styles', () => {
  const htmlEl = {
    style: { overflow: '', overflowY: '', paddingRight: '' },
    clientWidth: 1425,
  };
  const bodyEl = {
    style: { overflow: 'auto', overflowY: '', paddingRight: '8px' },
    clientWidth: 1425,
  };
  const tableScrollEl = {
    style: { overflow: '', overflowY: '', paddingRight: '' },
    offsetWidth: 1200,
    clientWidth: 1185,
  };

  const manager = createScrollLockManager({
    getWindowWidth: () => 1440,
    getHtmlElement: () => htmlEl,
    getBodyElement: () => bodyEl,
    getExtraScrollTargets: () => [tableScrollEl],
    getComputedPaddingRight: (el) => (el === bodyEl ? 8 : 0),
  });

  // First modal opens
  manager.lock();
  assert.equal(manager.getLockCount(), 1);
  assert.equal(htmlEl.style.overflow, 'hidden');
  assert.equal(bodyEl.style.overflow, 'hidden');
  assert.equal(bodyEl.style.paddingRight, '23px'); // 8px original + 15px scrollbar
  assert.equal(tableScrollEl.style.overflow, 'hidden');
  assert.equal(tableScrollEl.style.paddingRight, '15px');

  // Second nested modal opens -> original styles must NOT be clobbered
  manager.lock();
  assert.equal(manager.getLockCount(), 2);
  assert.equal(bodyEl.style.overflow, 'hidden');
  assert.equal(bodyEl.style.paddingRight, '23px');

  // Close inner modal -> still locked
  manager.unlock();
  assert.equal(manager.getLockCount(), 1);
  assert.equal(htmlEl.style.overflow, 'hidden');
  assert.equal(bodyEl.style.overflow, 'hidden');
  assert.equal(tableScrollEl.style.overflow, 'hidden');

  // Close outer modal -> exact original values restored
  manager.unlock();
  assert.equal(manager.getLockCount(), 0);
  assert.equal(htmlEl.style.overflow, '');
  assert.equal(bodyEl.style.overflow, 'auto');
  assert.equal(bodyEl.style.paddingRight, '8px');
  assert.equal(tableScrollEl.style.overflow, '');
  assert.equal(tableScrollEl.style.paddingRight, '');

  // Extra unlock is a safe no-op
  manager.unlock();
  assert.equal(manager.getLockCount(), 0);
});

test('scroll key helpers block background scroll keys while preserving form input editing', () => {
  assert.equal(isScrollKey('PageDown'), true);
  assert.equal(isScrollKey('PageUp'), true);
  assert.equal(isScrollKey('ArrowDown'), true);
  assert.equal(isScrollKey(' '), true);
  assert.equal(isScrollKey('Enter'), false);
  assert.equal(isScrollKey('Escape'), false);

  assert.equal(
    shouldBlockKeydownScroll({
      key: 'PageDown',
      isEditableTarget: false,
      isInsideAllowedScrollArea: false,
    }),
    true
  );
  assert.equal(
    shouldBlockKeydownScroll({
      key: ' ',
      isEditableTarget: true,
      isInsideAllowedScrollArea: false,
    }),
    false
  );
  assert.equal(
    shouldBlockKeydownScroll({
      key: 'ArrowDown',
      isEditableTarget: false,
      isInsideAllowedScrollArea: true,
    }),
    false
  );
});
