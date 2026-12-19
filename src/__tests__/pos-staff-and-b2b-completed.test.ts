import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { orderService } from '@/services/orderService';
import { staffService } from '@/services/staffService';
import { b2bRfqService } from '@/services/b2bRfqService';
import { vi } from '@/i18n/vi';
import { en } from '@/i18n/en';
import {
  canUserModifyOrder,
  isPosOrder,
  isStockReportOwner,
  resolveOrderStaffName,
  resolveStockReportReporterName,
} from '@/utils/posPermissions';
import {
  B2B_RFQ_STATUSES,
  B2B_RFQ_STATUS_BADGE_STYLES,
} from '@/constants/b2bRfq';
import type { B2bRfqStatus } from '@/types/b2b';

test('Mục 2: posPermissions resolves staffName, identifies POS orders, and restricts STAFF actions to own orders', () => {
  const ownPosOrder = {
    id: 'ord-1',
    orderCode: 'POS-20261217-1001',
    staffId: 'staff-a',
    staffName: 'Nguyễn Văn A',
  };
  const otherPosOrder = {
    id: 'ord-2',
    orderCode: 'POS-20261217-1002',
    staffId: 'staff-b',
    staff: { id: 'staff-b', fullName: 'Trần Thị B' },
  };
  const onlineOrder = {
    id: 'ord-3',
    orderCode: 'COBI-20261217-9999',
    staffId: null,
  };

  assert.equal(resolveOrderStaffName(ownPosOrder), 'Nguyễn Văn A');
  assert.equal(resolveOrderStaffName(otherPosOrder), 'Trần Thị B');
  assert.equal(resolveOrderStaffName(onlineOrder), null);

  assert.equal(isPosOrder(ownPosOrder), true);
  assert.equal(isPosOrder(otherPosOrder), true);
  assert.equal(isPosOrder(onlineOrder), false);

  // STAFF can only modify/cancel their own orders
  const staffA = { id: 'staff-a', role: 'STAFF' as const };
  assert.equal(canUserModifyOrder(ownPosOrder, staffA), true);
  assert.equal(canUserModifyOrder(otherPosOrder, staffA), false);
  assert.equal(canUserModifyOrder(onlineOrder, staffA), false);

  // MANAGER and ADMIN can modify branch/all orders
  assert.equal(canUserModifyOrder(otherPosOrder, { id: 'mgr-1', role: 'BRANCH_MANAGER' }), true);
  assert.equal(canUserModifyOrder(otherPosOrder, { id: 'adm-1', role: 'ADMIN' }), true);
  assert.equal(canUserModifyOrder(ownPosOrder, { id: 'cust-1', role: 'CUSTOMER' }), false);

  // Stock report ownership & reporter name
  assert.equal(
    isStockReportOwner({ staffId: 'staff-a', staffName: 'Nguyễn Văn A' }, staffA),
    true
  );
  assert.equal(
    isStockReportOwner({ staffId: 'staff-b', staff: { id: 'staff-b', fullName: 'Trần Thị B' } }, staffA),
    false
  );
  assert.equal(
    resolveStockReportReporterName({ staffName: 'Nguyễn Văn A' }),
    'Nguyễn Văn A'
  );
  assert.equal(
    resolveStockReportReporterName({ staff: { id: 'staff-b', fullName: 'Trần Thị B' } }),
    'Trần Thị B'
  );
});

test('Mục 2: orderService & staffService forward staffId filter and support POS list/cancel endpoints', async () => {
  const origGet = api.get;
  const origPatch = api.patch;
  const calls: Array<{ method: string; url: string; params?: unknown }> = [];

  api.get = (async (url: string, config?: { params?: unknown }) => {
    calls.push({ method: 'GET', url, params: config?.params });
    if (url === API_ENDPOINTS.STAFF.SALES_REPORT) {
      return {
        data: {
          branchId: 'b1',
          staffId: 'staff-a',
          range: { from: '2026-12-17', to: '2026-12-17' },
          summary: {
            totalOrders: 1,
            totalRevenue: 120000,
            totalItemsSold: 3,
            paymentMethodBreakdown: {
              CASH: { orders: 1, revenue: 120000 },
              BANK_TRANSFER: { orders: 0, revenue: 0 },
            },
          },
          productsSold: [],
          orders: [
            {
              id: 'ord-1',
              orderCode: 'POS-20261217-1001',
              status: 'DELIVERED',
              paymentMethod: 'CASH',
              paymentStatus: 'PAID',
              totalAmount: 120000,
              createdAt: '2026-12-17T08:00:00.000Z',
              staffId: 'staff-a',
              staffName: 'Nguyễn Văn A',
            },
          ],
        },
      };
    }
    return {
      data: {
        data: [],
        meta: { total: 0, page: 1, limit: 10, totalPages: 0, statusCounts: {}, pendingOrders: [] },
      },
    };
  }) as typeof api.get;

  api.patch = (async (url: string) => {
    calls.push({ method: 'PATCH', url });
    return { data: { id: 'ord-1', orderCode: 'POS-20261217-1001', status: 'CANCELLED' } };
  }) as typeof api.patch;

  try {
    await orderService.getAllPaged({
      branchId: 'b1',
      staffId: 'staff-a',
      page: 1,
      limit: 10,
    });
    await staffService.listPosOrders({
      branchId: 'b1',
      staffId: 'staff-a',
      page: 1,
      limit: 10,
    });
    const report = await staffService.getSalesReport({
      date: '2026-12-17',
      branchId: 'b1',
      staffId: 'staff-a',
    });
    assert.equal(report.orders?.[0]?.staffName, 'Nguyễn Văn A');

    const cancelled = await staffService.cancelPosOrder('ord-1');
    assert.equal(cancelled.status, 'CANCELLED');

    assert.deepEqual(
      calls.map((c) => `${c.method} ${c.url}`),
      [
        'GET /orders',
        'GET /staff/pos-orders',
        'GET /staff/reports/sales',
        'PATCH /staff/pos-orders/ord-1/cancel',
      ]
    );
    assert.equal((calls[0].params as Record<string, unknown>).staffId, 'staff-a');
    assert.equal((calls[1].params as Record<string, unknown>).staffId, 'staff-a');
    assert.equal((calls[2].params as Record<string, unknown>).staffId, 'staff-a');
  } finally {
    api.get = origGet;
    api.patch = origPatch;
  }
});

test('Mục 5: B2B RFQ supports COMPLETED status with distinct badge style and VI/EN labels', async () => {
  const completedStatus: B2bRfqStatus = 'COMPLETED';
  assert.equal(B2B_RFQ_STATUSES.includes(completedStatus), true);
  assert.notEqual(
    B2B_RFQ_STATUS_BADGE_STYLES.COMPLETED,
    B2B_RFQ_STATUS_BADGE_STYLES.WON
  );
  assert.equal(vi.b2bRfq.statuses.COMPLETED, 'Hoàn tất');
  assert.equal(en.b2bRfq.statuses.COMPLETED, 'Completed');

  const origPatch = api.patch;
  let patchedBody: Record<string, unknown> = {};
  api.patch = (async (_url: string, body?: unknown) => {
    patchedBody = (body || {}) as Record<string, unknown>;
    return {
      data: {
        id: 'rfq-9',
        status: 'COMPLETED',
        adminNote: 'Completed onboarding & delivery',
      },
    };
  }) as typeof api.patch;

  try {
    const updated = await b2bRfqService.updateStatus('rfq-9', {
      status: 'COMPLETED',
      adminNote: 'Completed onboarding & delivery',
    });
    assert.equal(patchedBody.status, 'COMPLETED');
    assert.equal(updated.status, 'COMPLETED');
  } finally {
    api.patch = origPatch;
  }
});
