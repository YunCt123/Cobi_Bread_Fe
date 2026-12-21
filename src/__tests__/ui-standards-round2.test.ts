import assert from 'node:assert/strict';
import { computeSharePercentages } from '@/services/analyticsService';
import {
  useGlobalLoadingStore,
  withGlobalLoading,
} from '@/stores/globalLoading.store';
import {
  ORDER_STATUS_DOT_COLORS,
  ORDER_STATUS_STYLES,
} from '@/constants/status';
import {
  B2B_RFQ_STATUSES,
  B2B_RFQ_STATUS_BADGE_STYLES,
  B2B_RFQ_STATUS_DOT_COLORS,
} from '@/constants/b2bRfq';
import type { OrderStatus } from '@/types/order';

function runTest(name: string, fn: () => void | Promise<void>) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      console.log(`PASS: ${name}`);
    });
}

async function main() {
  await runTest('computeSharePercentages calculates real % summing to 100 when omitted', () => {
    const shares = computeSharePercentages([
      { revenue: 100000, percentage: 0 },
      { revenue: 100000, percentage: 0 },
      { revenue: 100000, percentage: 0 },
    ]);
    assert.equal(shares.length, 3);
    const total = Number(shares.reduce((a, b) => a + b, 0).toFixed(1));
    assert.equal(total, 100);
    assert.ok(shares.every((s) => s >= 33.3 && s <= 33.4));

    const uneven = computeSharePercentages([
      { revenue: 750000 },
      { revenue: 250000 },
    ]);
    assert.deepEqual(uneven, [75, 25]);
  });

  await runTest('computeSharePercentages preserves backend percentages when provided', () => {
    const shares = computeSharePercentages([
      { revenue: 500, percentage: 60 },
      { revenue: 500, percentage: 40 },
    ]);
    assert.deepEqual(shares, [60, 40]);
  });

  await runTest('computeSharePercentages handles empty and zero-revenue arrays safely', () => {
    assert.deepEqual(computeSharePercentages([]), []);
    assert.deepEqual(
      computeSharePercentages([
        { revenue: 0, percentage: 0 },
        { revenue: 0, percentage: 0 },
      ]),
      [0, 0]
    );
  });

  await runTest('globalLoading store supports nested reference counting and never goes negative', () => {
    const store = useGlobalLoadingStore.getState();
    store.resetLoading();
    assert.equal(useGlobalLoadingStore.getState().pendingCount, 0);

    store.beginLoading('First');
    store.beginLoading('Second');
    assert.equal(useGlobalLoadingStore.getState().pendingCount, 2);

    store.endLoading();
    assert.equal(useGlobalLoadingStore.getState().pendingCount, 1);

    store.endLoading();
    assert.equal(useGlobalLoadingStore.getState().pendingCount, 0);
    assert.equal(useGlobalLoadingStore.getState().message, null);

    // Extra end calls never go below zero
    store.endLoading();
    assert.equal(useGlobalLoadingStore.getState().pendingCount, 0);
  });

  await runTest('withGlobalLoading resets loading state even when mutation throws', async () => {
    useGlobalLoadingStore.getState().resetLoading();

    const result = await withGlobalLoading(async () => {
      assert.equal(useGlobalLoadingStore.getState().pendingCount, 1);
      return 'ok';
    });
    assert.equal(result, 'ok');
    assert.equal(useGlobalLoadingStore.getState().pendingCount, 0);

    await assert.rejects(async () => {
      await withGlobalLoading(async () => {
        assert.equal(useGlobalLoadingStore.getState().pendingCount, 1);
        throw new Error('boom');
      });
    }, /boom/);
    assert.equal(useGlobalLoadingStore.getState().pendingCount, 0);
  });

  await runTest('ORDER_STATUS_STYLES and DOT_COLORS cover all statuses with CANCELLED red', () => {
    const statuses: OrderStatus[] = [
      'PENDING',
      'PAID',
      'CONFIRMED',
      'PROCESSING',
      'SHIPPING',
      'DELIVERED',
      'CANCELLED',
    ];
    for (const status of statuses) {
      assert.ok(ORDER_STATUS_STYLES[status], `Missing badge style for ${status}`);
      assert.ok(ORDER_STATUS_DOT_COLORS[status], `Missing dot color for ${status}`);
    }
    assert.match(ORDER_STATUS_STYLES.CANCELLED, /red/);
    assert.match(ORDER_STATUS_DOT_COLORS.CANCELLED, /red/);
    assert.doesNotMatch(ORDER_STATUS_STYLES.CANCELLED, /sky|blue/);
  });

  await runTest('B2B RFQ status badges and dots cover every status cleanly', () => {
    for (const status of B2B_RFQ_STATUSES) {
      assert.ok(B2B_RFQ_STATUS_BADGE_STYLES[status], `Missing B2B style for ${status}`);
      assert.ok(B2B_RFQ_STATUS_DOT_COLORS[status], `Missing B2B dot for ${status}`);
    }
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
