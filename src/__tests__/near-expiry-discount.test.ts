import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '@/api/axios';
import { nearExpiryDiscountService } from '@/services/nearExpiryDiscountService';
import { orderService } from '@/services/orderService';
import { productService } from '@/services/productService';
import {
  simulateNearExpiryDiscount,
  sortNearExpiryRulesDesc,
  validateNearExpiryRules,
} from '@/utils/nearExpiryDiscount';
import { resolveProductPricing } from '@/utils/b2bPricing';

test('validateNearExpiryRules enforces range, uniqueness, and active monotonicity matching BE', () => {
  const resBad = validateNearExpiryRules([
    { key: '1', hoursBeforeExpiry: 0, discountPercent: 20, isActive: true },
    { key: '2', hoursBeforeExpiry: 24, discountPercent: 95, isActive: true },
    { key: '3', hoursBeforeExpiry: 24, discountPercent: 10, isActive: true },
  ]);
  assert.equal(resBad.valid, false);
  assert.ok(resBad.rowErrors['1']);
  assert.ok(resBad.rowErrors['2']);
  assert.ok(resBad.rowErrors['3']);

  const resNonMonotonic = validateNearExpiryRules([
    { key: 'far', hoursBeforeExpiry: 48, discountPercent: 30, isActive: true },
    { key: 'near', hoursBeforeExpiry: 12, discountPercent: 20, isActive: true },
  ]);
  assert.equal(resNonMonotonic.valid, false);
  assert.ok(resNonMonotonic.rowErrors['near']);

  const resInactiveIgnored = validateNearExpiryRules([
    { key: 'far', hoursBeforeExpiry: 48, discountPercent: 30, isActive: true },
    { key: 'near-off', hoursBeforeExpiry: 12, discountPercent: 10, isActive: false },
    { key: 'near-on', hoursBeforeExpiry: 10, discountPercent: 40, isActive: true },
  ]);
  assert.equal(resInactiveIgnored.valid, true);
});

test('simulateNearExpiryDiscount and sortNearExpiryRulesDesc match BE selection rule', () => {
  const sorted = sortNearExpiryRulesDesc([
    { key: 'a', hoursBeforeExpiry: 12, discountPercent: 40, isActive: true },
    { key: 'b', hoursBeforeExpiry: 48, discountPercent: 20, isActive: true },
    { key: 'c', hoursBeforeExpiry: 24, discountPercent: 30, isActive: false },
  ]);
  assert.deepEqual(
    sorted.map((r) => r.hoursBeforeExpiry),
    [48, 24, 12]
  );

  // 30h matches 48h active rule (20%)
  assert.deepEqual(simulateNearExpiryDiscount(true, sorted, 30), {
    matchedHours: 48,
    discountPercent: 20,
  });
  // 10h matches 12h active rule (40%)
  assert.deepEqual(simulateNearExpiryDiscount(true, sorted, 10), {
    matchedHours: 12,
    discountPercent: 40,
  });
  // Disabled program gives 0%
  assert.deepEqual(simulateNearExpiryDiscount(false, sorted, 10), {
    matchedHours: null,
    discountPercent: 0,
  });
});

test('nearExpiryDiscountService, orderService.quote, and productService branchId call exact BE endpoints', async () => {
  const calls: Array<{ method: string; url: string; body?: unknown; params?: unknown }> = [];
  const origGet = api.get;
  const origPut = api.put;
  const origPost = api.post;

  api.get = (async (url: string, cfg?: { params?: unknown }) => {
    calls.push({ method: 'GET', url, params: cfg?.params });
    return {
      data: {
        branchId: 'b-1',
        programEnabled: true,
        applyToB2b: false,
        rules: [],
      },
    };
  }) as typeof api.get;

  api.put = (async (url: string, body?: unknown) => {
    calls.push({ method: 'PUT', url, body });
    return { data: body };
  }) as typeof api.put;

  api.post = (async (url: string, body?: unknown) => {
    calls.push({ method: 'POST', url, body });
    return {
      data: {
        branchId: 'b-1',
        source: 'RETAIL',
        programEnabled: true,
        applyToB2b: false,
        deliveryType: 'PICKUP',
        items: [],
        originalSubtotal: 35000,
        nearExpiryDiscountTotal: 7000,
        subtotal: 28000,
        discountAmount: 0,
        shippingFee: 0,
        totalAmount: 28000,
        quotedAt: '2026-12-24T00:00:00.000Z',
      },
    };
  }) as typeof api.post;

  try {
    await nearExpiryDiscountService.getBranchConfig('b-1');
    await nearExpiryDiscountService.replaceBranchConfig('b-1', {
      programEnabled: true,
      applyToB2b: true,
      rules: [{ hoursBeforeExpiry: 24, discountPercent: 30, isActive: true }],
    });
    await orderService.quote({
      branchId: 'b-1',
      items: [{ productId: 'p-1', quantity: 1 }],
      deliveryType: 'PICKUP',
    });
    await productService.getAll({ branchId: 'b-1', lang: 'vi' });
    await productService.getBySlug('banh-mi', 'vi', 'b-1');

    assert.equal(calls[0].url, '/branches/b-1/near-expiry-discount');
    assert.equal(calls[1].method, 'PUT');
    assert.equal(calls[1].url, '/branches/b-1/near-expiry-discount');
    assert.deepEqual(calls[1].body, {
      programEnabled: true,
      applyToB2b: true,
      rules: [{ hoursBeforeExpiry: 24, discountPercent: 30, isActive: true }],
    });
    assert.equal(calls[2].url, '/orders/quote');
    assert.deepEqual(calls[3].params, { branchId: 'b-1', lang: 'vi' });
    assert.deepEqual(calls[4].params, { lang: 'vi', branchId: 'b-1' });
  } finally {
    api.get = origGet;
    api.put = origPut;
    api.post = origPost;
  }
});

test('resolveProductPricing preserves B2B wholesale without breaking near-expiry branchPricing', () => {
  const nearExpiryRetail = resolveProductPricing(
    {
      price: 35000,
      branchPricing: {
        branchId: 'b-1',
        originalPrice: 35000,
        effectivePrice: 28000,
        discountPercent: 20,
        nearExpiryDiscountAmount: 7000,
        isNearExpiryApplied: true,
        discountReason: 'NEAR_EXPIRY',
      },
    },
    'CUSTOMER'
  );
  assert.equal(nearExpiryRetail.isNearExpiry, true);
  assert.equal(nearExpiryRetail.displayPrice, 28000);
  assert.equal(nearExpiryRetail.originalPrice, 35000);
  assert.equal(nearExpiryRetail.discountPercent, 20);

  const b2bWholesale = resolveProductPricing(
    {
      price: 35000,
      retailPrice: 35000,
      wholesalePrice: 25000,
      effectiveWholesalePrice: 25000,
    },
    'B2B'
  );
  assert.equal(b2bWholesale.isWholesale, true);
  assert.equal(b2bWholesale.isNearExpiry, false);
  assert.equal(b2bWholesale.displayPrice, 25000);
});
