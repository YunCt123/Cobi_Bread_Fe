import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { orderService } from '@/services/orderService';
import {
  getCancelledOrderActionsAvailability,
  getCancelledOrderErrorMessage,
  isOrderArchived,
} from '@/utils/cancelledOrderActions';

test('cancelled order action availability matches BE role & branch scope', () => {
  const cancelledOrderB1 = {
    status: 'CANCELLED' as const,
    branchId: 'b-1',
    archivedAt: null,
  };
  const archivedOrderB1 = {
    status: 'CANCELLED' as const,
    branchId: 'b-1',
    archivedAt: '2026-12-24T00:00:00.000Z',
  };
  const pendingOrderB1 = {
    status: 'PENDING' as const,
    branchId: 'b-1',
    archivedAt: null,
  };

  // Non-cancelled orders never expose actions
  assert.deepEqual(
    getCancelledOrderActionsAvailability(pendingOrderB1, { role: 'ADMIN', branchId: null }),
    { canRestore: false, canRecreate: false, canArchive: false }
  );

  // ADMIN can restore, recreate, archive any CANCELLED order (archive hidden if already archived)
  assert.deepEqual(
    getCancelledOrderActionsAvailability(cancelledOrderB1, { role: 'ADMIN', branchId: null }),
    { canRestore: true, canRecreate: true, canArchive: true }
  );
  assert.deepEqual(
    getCancelledOrderActionsAvailability(archivedOrderB1, { role: 'ADMIN', branchId: null }),
    { canRestore: true, canRecreate: true, canArchive: false }
  );
  assert.equal(isOrderArchived(archivedOrderB1), true);
  assert.equal(isOrderArchived(cancelledOrderB1), false);

  // BRANCH_MANAGER & STAFF only inside own branch
  assert.deepEqual(
    getCancelledOrderActionsAvailability(cancelledOrderB1, {
      role: 'BRANCH_MANAGER',
      branchId: 'b-1',
    }),
    { canRestore: true, canRecreate: true, canArchive: true }
  );
  assert.deepEqual(
    getCancelledOrderActionsAvailability(cancelledOrderB1, {
      role: 'STAFF',
      branchId: 'b-2',
    }),
    { canRestore: false, canRecreate: false, canArchive: false }
  );

  // CUSTOMER/B2B denied
  assert.deepEqual(
    getCancelledOrderActionsAvailability(cancelledOrderB1, {
      role: 'CUSTOMER',
      branchId: null,
    }),
    { canRestore: false, canRecreate: false, canArchive: false }
  );
});

test('getCancelledOrderErrorMessage maps BE message, 409, 403, and 404 clearly', () => {
  const errWithMsg = { response: { status: 409, data: { message: 'Không đủ tồn kho lô FEFO' } } };
  assert.equal(
    getCancelledOrderErrorMessage(errWithMsg, 'fallback', 'restore'),
    'Không đủ tồn kho lô FEFO'
  );
  assert.match(
    getCancelledOrderErrorMessage({ response: { status: 409 } }, 'fallback', 'restore'),
    /tồn kho/i
  );
  assert.match(
    getCancelledOrderErrorMessage({ response: { status: 403 } }, 'fallback', 'archive'),
    /quyền/i
  );
  assert.match(
    getCancelledOrderErrorMessage({ response: { status: 404 } }, 'fallback', 'recreate'),
    /Không tìm thấy/i
  );
});

test('orderService calls exact BE restore, recreate, archive, and includeArchived endpoints', async () => {
  const origPost = api.post;
  const origPatch = api.patch;
  const origGet = api.get;
  const calls: Array<{ method: string; url: string; params?: unknown }> = [];

  api.post = (async (url: string) => {
    calls.push({ method: 'POST', url });
    return { data: { id: 'ord-new', orderCode: 'CB-NEW', status: 'PENDING' } };
  }) as typeof api.post;

  api.patch = (async (url: string) => {
    calls.push({ method: 'PATCH', url });
    return { data: { id: 'ord-1', archivedAt: '2026-12-24T00:00:00.000Z' } };
  }) as typeof api.patch;

  api.get = (async (url: string, config?: { params?: unknown }) => {
    calls.push({ method: 'GET', url, params: config?.params });
    return {
      data: {
        data: [],
        meta: { total: 0, page: 1, limit: 10, totalPages: 0, statusCounts: {}, pendingOrders: [] },
      },
    };
  }) as typeof api.get;

  try {
    await orderService.restore('ord-1');
    await orderService.recreate('ord-1');
    await orderService.archive('ord-1');
    await orderService.getAllPaged({
      statusGroup: 'CANCELLED_GROUP',
      includeArchived: true,
      page: 1,
      limit: 10,
    });

    assert.deepEqual(
      calls.map((c) => `${c.method} ${c.url}`),
      [
        `POST ${API_ENDPOINTS.ORDERS.RESTORE('ord-1')}`,
        `POST ${API_ENDPOINTS.ORDERS.RECREATE('ord-1')}`,
        `PATCH ${API_ENDPOINTS.ORDERS.ARCHIVE('ord-1')}`,
        `GET ${API_ENDPOINTS.ORDERS.BASE}`,
      ]
    );
    assert.deepEqual(calls[3].params, {
      statusGroup: 'CANCELLED_GROUP',
      includeArchived: true,
      page: 1,
      limit: 10,
    });
  } finally {
    api.post = origPost;
    api.patch = origPatch;
    api.get = origGet;
  }
});
