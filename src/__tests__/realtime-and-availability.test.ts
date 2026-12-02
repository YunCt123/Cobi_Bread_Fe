import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { api } from '@/api/axios';
import { inventoryService } from '@/services/inventoryService';
import {
  canAddProductToCart,
  parseBranchAvailabilityResponse,
  resolveProductStockFromSnapshot,
  validateCartStockForBranch,
} from '@/utils/stock';
import { createDebouncedEventHandler, subscribeSocketEvents } from '@/lib/realtimeHelpers';

describe('AvailabilityMap Parsing, ProductCard Cap & Realtime Event Tests', () => {
  it('parseBranchAvailabilityResponse parses direct and { data } wrapped { items, availabilityMap } responses', () => {
    const direct = parseBranchAvailabilityResponse({
      branchId: 'br-q7',
      branchName: 'Cobi Bread Phú Mỹ Hưng',
      region: 'Hồ Chí Minh',
      items: [
        { productId: 'p1', availableQty: 50, isOutOfStock: false },
        { productId: 'p2', availableQty: 25, isOutOfStock: false },
        { productId: 'p3', availableQty: 0, isOutOfStock: true },
      ],
      availabilityMap: {
        p1: 50,
        p2: 25,
        p3: 0,
      },
    });

    assert.equal(direct.branchId, 'br-q7');
    assert.equal(direct.branchName, 'Cobi Bread Phú Mỹ Hưng');
    assert.equal(direct.availabilityMap.p1, 50);
    assert.equal(direct.availabilityMap.p2, 25);
    assert.equal(direct.availabilityMap.p3, 0);

    const wrapped = parseBranchAvailabilityResponse({
      data: {
        branchId: 'br-bd',
        branchName: 'Cobi Bình Dương',
        region: 'Bình Dương',
        items: [{ productId: 'p9', availableQty: 12 }],
        availabilityMap: { p9: 12 },
      },
    });

    assert.equal(wrapped.branchId, 'br-bd');
    assert.equal(wrapped.availabilityMap.p9, 12);

    // Fallback to items when availabilityMap is missing a key
    const fallbackOnlyItems = parseBranchAvailabilityResponse({
      branchId: 'br-q1',
      items: [{ productId: 'p7', availableQty: 7 }],
    });
    assert.equal(fallbackOnlyItems.availabilityMap.p7, 7);
  });

  it('resolveProductStockFromSnapshot and validateCartStockForBranch detect STALE_PRODUCT, OUT_OF_STOCK, EXCEEDS_STOCK, and VALID', () => {
    const snapshot = parseBranchAvailabilityResponse({
      branchId: 'br-q7',
      branchName: 'Cobi Q7',
      items: [
        { productId: 'p-valid', availableQty: 50 },
        { productId: 'p-low', availableQty: 3 },
        { productId: 'p-zero', availableQty: 0 },
      ],
      availabilityMap: {
        'p-valid': 50,
        'p-low': 3,
        'p-zero': 0,
      },
    });

    assert.deepEqual(resolveProductStockFromSnapshot(snapshot, 'p-valid'), {
      exists: true,
      availableQty: 50,
      isOutOfStock: false,
    });
    assert.deepEqual(resolveProductStockFromSnapshot(snapshot, 'p-stale-uuid'), {
      exists: false,
      availableQty: 0,
      isOutOfStock: true,
    });

    const check = validateCartStockForBranch(
      [
        { productId: 'p-valid', name: 'Croissant', quantity: 2 },
        { productId: 'p-low', name: 'Shokupan', quantity: 5 },
        { productId: 'p-zero', name: 'Pocket Toast', quantity: 1 },
        { productId: 'p-stale-uuid', name: 'Old Seed Bread', quantity: 1 },
      ],
      snapshot
    );

    assert.equal(check.isValid, false);
    assert.equal(check.issues.length, 3);
    assert.equal(check.issues[0].reason, 'EXCEEDS_STOCK');
    assert.equal(check.issues[0].availableQty, 3);
    assert.equal(check.issues[1].reason, 'OUT_OF_STOCK');
    assert.equal(check.issues[2].reason, 'STALE_PRODUCT');
  });

  it('inventoryService.getBranchAvailabilitySnapshot reads availabilityMap from GET /inventory/availability', async () => {
    const origGet = api.get;
    api.get = (async () => ({
      data: {
        branchId: 'br-q7',
        branchName: 'Cobi Q7',
        region: 'Hồ Chí Minh',
        items: [
          { productId: 'p1', productName: 'Croissant', availableQty: 50, isOutOfStock: false },
          { productId: 'p2', productName: 'Shokupan', availableQty: 25, isOutOfStock: false },
        ],
        availabilityMap: { p1: 50, p2: 25 },
      },
    })) as typeof api.get;

    try {
      const snapshot = await inventoryService.getBranchAvailabilitySnapshot('br-q7', 'vi');
      assert.equal(snapshot.branchId, 'br-q7');
      assert.equal(snapshot.availabilityMap.p1, 50);
      assert.equal(snapshot.availabilityMap.p2, 25);
      assert.equal(snapshot.items.length, 2);
    } finally {
      api.get = origGet;
    }
  });

  it('canAddProductToCart enforces currentInCart + 1 <= availableQty on ProductCard', () => {
    assert.deepEqual(canAddProductToCart(0, 1, 5), {
      allowed: true,
      reason: null,
      maxAllowed: 5,
    });
    assert.deepEqual(canAddProductToCart(5, 1, 5), {
      allowed: false,
      reason: 'EXCEEDS_STOCK',
      maxAllowed: 5,
    });
    assert.deepEqual(canAddProductToCart(0, 1, 0), {
      allowed: false,
      reason: 'OUT_OF_STOCK',
      maxAllowed: 0,
    });
    assert.deepEqual(canAddProductToCart(0, 1, undefined), {
      allowed: true,
      reason: null,
      maxAllowed: null,
    });
  });

  it('createDebouncedEventHandler coalesces bursts within 200ms and subscribeSocketEvents cleans up on unmount', async () => {
    const calls: unknown[] = [];
    const { trigger, cancel } = createDebouncedEventHandler((payload) => {
      calls.push(payload);
    }, 30);

    trigger({ seq: 1 });
    trigger({ seq: 2 });
    trigger({ seq: 3 });

    assert.equal(calls.length, 0);
    await new Promise((r) => setTimeout(r, 55));
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], { seq: 3 });

    // Verify cancel prevents invocation after unmount
    trigger({ seq: 4 });
    cancel();
    await new Promise((r) => setTimeout(r, 55));
    assert.equal(calls.length, 1);

    // Verify subscribeSocketEvents attaches and removes listeners cleanly
    const listeners = new Map<string, Set<(p: unknown) => void>>();
    const mockSocket = {
      on(ev: string, fn: (p: unknown) => void) {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev)!.add(fn);
      },
      off(ev: string, fn: (p: unknown) => void) {
        listeners.get(ev)?.delete(fn);
      },
    };

    const received: unknown[] = [];
    const unsubscribe = subscribeSocketEvents(
      mockSocket,
      ['inventory:updated', 'product:updated'],
      (payload) => received.push(payload),
      0
    );

    assert.equal(listeners.get('inventory:updated')?.size, 1);
    assert.equal(listeners.get('product:updated')?.size, 1);

    for (const fn of listeners.get('inventory:updated') || []) {
      fn({ branchId: 'br-1' });
    }
    assert.equal(received.length, 1);

    unsubscribe();
    assert.equal(listeners.get('inventory:updated')?.size, 0);
    assert.equal(listeners.get('product:updated')?.size, 0);
  });
});
