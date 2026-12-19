import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOrderShippingFee,
  getOrderMoneyBreakdown,
} from '@/utils/orderBreakdown';

test('getOrderMoneyBreakdown prioritizes explicit shippingFee from BE when provided', () => {
  const expressOrder = getOrderMoneyBreakdown({
    items: [
      { quantity: 2, unitPrice: 35000 },
      { quantity: 1, unitPrice: 40000 },
    ],
    subtotal: 110000,
    discountAmount: 10000,
    shippingFee: 25000,
    totalAmount: 125000,
  });

  assert.equal(expressOrder.itemsSubtotal, 110000);
  assert.equal(expressOrder.discount, 10000);
  assert.equal(expressOrder.shippingFee, 25000);
  assert.equal(expressOrder.totalAmount, 125000);
  assert.equal(
    expressOrder.itemsSubtotal - expressOrder.discount + expressOrder.shippingFee,
    expressOrder.totalAmount
  );

  // Explicit shippingFee: 0 must be respected even if totalAmount differs or matches
  const explicitFreeDelivery = getOrderMoneyBreakdown({
    items: [{ quantity: 1, unitPrice: 50000 }],
    discountAmount: 0,
    shippingFee: 0,
    totalAmount: 50000,
  });
  assert.equal(explicitFreeDelivery.shippingFee, 0);
  assert.equal(explicitFreeDelivery.itemsSubtotal, 50000);
  assert.equal(explicitFreeDelivery.totalAmount, 50000);
});

test('getOrderMoneyBreakdown falls back to deriving shippingFee from totalAmount for legacy orders', () => {
  const legacyExpressOrder = getOrderMoneyBreakdown({
    items: [{ quantity: 2, unitPrice: 45000 }],
    discountAmount: 5000,
    totalAmount: 110000,
  });

  assert.equal(legacyExpressOrder.itemsSubtotal, 90000);
  assert.equal(legacyExpressOrder.discount, 5000);
  assert.equal(legacyExpressOrder.shippingFee, 25000);

  const legacyPickupOrder = getOrderMoneyBreakdown({
    items: [{ quantity: 2, unitPrice: 45000 }],
    totalAmount: 90000,
  });
  assert.equal(legacyPickupOrder.itemsSubtotal, 90000);
  assert.equal(legacyPickupOrder.shippingFee, 0);

  // Never negative even if totalAmount < itemsSubtotal due to untracked adjustment
  const clampedOrder = getOrderMoneyBreakdown({
    items: [{ quantity: 1, unitPrice: 50000 }],
    totalAmount: 40000,
  });
  assert.equal(clampedOrder.shippingFee, 0);
});

test('formatOrderShippingFee distinguishes PICKUP free vs delivery 25,000d vs zero delivery fee', () => {
  assert.equal(formatOrderShippingFee(25000, 'EXPRESS_NOW', 'vi'), '25.000₫');
  assert.equal(formatOrderShippingFee(25000, 'SCHEDULED', 'en'), '25,000₫');
  assert.equal(
    formatOrderShippingFee(0, 'PICKUP', 'vi'),
    'Miễn phí (Nhận tại cửa hàng)'
  );
  assert.equal(formatOrderShippingFee(0, 'PICKUP', 'en'), 'Free (Pickup)');
  assert.equal(formatOrderShippingFee(0, 'EXPRESS_NOW', 'vi'), 'Miễn phí (0₫)');
  assert.equal(formatOrderShippingFee(0, 'EXPRESS_NOW', 'en'), 'Free (0₫)');
});
