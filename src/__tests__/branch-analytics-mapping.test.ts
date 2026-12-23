import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '@/api/axios';
import { analyticsService } from '@/services/analyticsService';

test('analyticsService.getBranchOverview maps storageTypeBreakdown, totalOrders, todayOrders, cancelledOrdersCount, recentOrders, and channel series from real BE contract', async () => {
  const origGet = api.get;
  let capturedParams: unknown;

  api.get = (async (_url: string, config?: { params?: unknown }) => {
    capturedParams = config?.params;
    return {
      data: {
        range: '30d',
        sourceFilter: 'all',
        branchId: 'branch-q7',
        branchName: 'Cobi Bread Quận 7',
        branchNameEn: 'Cobi Bread District 7',
        sourceBreakdown: {
          all: { revenue: 1000000, paidRevenue: 900000, orders: 10, completedOrders: 7 },
          retail: { revenue: 400000, paidRevenue: 400000, orders: 4, completedOrders: 3 },
          pos: { revenue: 350000, paidRevenue: 350000, orders: 4, completedOrders: 4 },
          b2b: { revenue: 250000, paidRevenue: 150000, orders: 2, completedOrders: 0 },
        },
        kpis: {
          todayRevenue: 200000,
          todayOrders: 2,
          totalRevenue: 1000000,
          totalOrders: 10,
          completedOrdersCount: 7,
          paidOrdersCount: 8,
          cancelledOrdersCount: 1,
          pendingOrdersCount: 2,
          shippingOrdersCount: 1,
          expiringSoonBatchesCount: 3,
          expiredBatchesCount: 1,
        },
        revenueSeries: [
          {
            date: '2026-12-23',
            revenue: 200000,
            paidRevenue: 200000,
            orders: 2,
            retailRevenue: 100000,
            posRevenue: 100000,
            b2bRevenue: 0,
          },
        ],
        storageTypeBreakdown: [
          { storageType: 'FRESH', revenue: 600000, quantitySold: 20, stockQuantity: 45 },
          { storageType: 'FROZEN', revenue: 400000, quantitySold: 10, stockQuantity: 30 },
          { storageType: 'AMBIENT', revenue: 0, quantitySold: 0, stockQuantity: 10 },
        ],
        orderStatusBreakdown: [
          { status: 'PENDING', count: 2, revenue: 200000 },
          { status: 'DELIVERED', count: 7, revenue: 700000 },
          { status: 'CANCELLED', count: 1, revenue: 100000 },
        ],
        paymentMethodBreakdown: [
          { paymentMethod: 'COD', count: 6, revenue: 600000 },
          { paymentMethod: 'BANK_TRANSFER', count: 4, revenue: 400000 },
        ],
        recentOrders: [
          {
            id: 'ord-1',
            orderCode: 'CB-20261223-0001',
            source: 'POS',
            status: 'DELIVERED',
            paymentMethod: 'COD',
            paymentStatus: 'PAID',
            deliveryType: 'PICKUP',
            totalAmount: 100000,
            branchId: 'branch-q7',
            branchName: 'Cobi Bread Quận 7',
            customerName: 'Khách lẻ',
            createdAt: '2026-12-23T05:00:00.000Z',
          },
        ],
        topProducts: [
          {
            productId: 'prod-1',
            sku: 'CB-01',
            name: 'Bánh Mì Kem Tươi',
            storageType: 'FRESH',
            quantitySold: 20,
            revenue: 600000,
          },
        ],
      },
    };
  }) as typeof api.get;

  try {
    const res = await analyticsService.getBranchOverview(30, undefined, 'all');
    assert.deepEqual(capturedParams, { range: '30d', days: 30, source: 'all' });
    assert.equal(res.kpis.todayRevenue, 200000);
    assert.equal(res.kpis.todayOrders, 2);
    assert.equal(res.kpis.periodRevenue, 1000000);
    assert.equal(res.kpis.totalOrders, 10);
    assert.equal(res.kpis.cancelledOrdersCount, 1);
    assert.equal(res.kpis.expiredBatchesCount, 1);
    assert.equal(res.storageBreakdown.length, 3);
    assert.equal(res.storageBreakdown[0].storageType, 'FRESH');
    assert.equal(res.storageBreakdown[0].revenue, 600000);
    assert.equal(res.storageBreakdown[0].units, 20);
    assert.equal(res.storageBreakdown[0].percentage, 60);
    assert.equal(res.storageBreakdown[0].labelVi, 'Bánh tươi (0–10°C)');
    assert.equal(res.storageBreakdown[1].percentage, 40);
    assert.equal(res.storageBreakdown[2].percentage, 0);
    assert.equal(res.recentOrders?.length, 1);
    assert.equal(res.recentOrders?.[0].orderCode, 'CB-20261223-0001');
    assert.equal(res.paymentMethodBreakdown?.[0].method, 'COD');
    assert.equal(res.paymentMethodBreakdown?.[0].revenue, 600000);
    assert.equal(res.sourceBreakdown?.all.revenue, 1000000);
  } finally {
    api.get = origGet;
  }
});
