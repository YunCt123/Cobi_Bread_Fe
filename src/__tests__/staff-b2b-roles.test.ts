import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { authService } from '@/services/authService';
import { b2bRfqService } from '@/services/b2bRfqService';
import { staffService } from '@/services/staffService';
import {
  canRoleAccessPath,
  getDefaultHomeRouteForRole,
  requiresBranchAssignment,
} from '@/utils/roleRouting';
import { addPosCartItem, updatePosCartItemQty } from '@/utils/posCart';

test('roleRouting computes home routes and enforces strict STAFF / B2B / ADMIN / MANAGER / mustChangePassword guards', () => {
  assert.equal(getDefaultHomeRouteForRole('ADMIN'), '/admin');
  assert.equal(getDefaultHomeRouteForRole('BRANCH_MANAGER'), '/manager');
  assert.equal(getDefaultHomeRouteForRole('STAFF'), '/staff');
  assert.equal(getDefaultHomeRouteForRole('B2B'), '/');
  assert.equal(getDefaultHomeRouteForRole('CUSTOMER'), '/');
  assert.equal(getDefaultHomeRouteForRole('B2B', true), '/change-password');
  assert.equal(getDefaultHomeRouteForRole('STAFF', true), '/change-password');

  // Mandatory password change blocks every route except /change-password
  assert.deepEqual(canRoleAccessPath('B2B', '/', true), {
    allowed: false,
    redirectTo: '/change-password',
  });
  assert.deepEqual(canRoleAccessPath('B2B', '/products', true), {
    allowed: false,
    redirectTo: '/change-password',
  });
  assert.deepEqual(canRoleAccessPath('B2B', '/change-password', true), {
    allowed: true,
  });

  // STAFF can only access /staff/*, blocked from /admin and /manager
  assert.deepEqual(canRoleAccessPath('STAFF', '/staff'), { allowed: true });
  assert.deepEqual(canRoleAccessPath('STAFF', '/staff/reports'), { allowed: true });
  assert.deepEqual(canRoleAccessPath('STAFF', '/admin/orders'), {
    allowed: false,
    redirectTo: '/staff',
  });
  assert.deepEqual(canRoleAccessPath('STAFF', '/manager/inventory'), {
    allowed: false,
    redirectTo: '/staff',
  });

  // B2B uses storefront like customer; blocked from all portals
  assert.deepEqual(canRoleAccessPath('B2B', '/products'), { allowed: true });
  assert.deepEqual(canRoleAccessPath('B2B', '/b2b/requests'), { allowed: true });
  assert.deepEqual(canRoleAccessPath('B2B', '/staff'), {
    allowed: false,
    redirectTo: '/',
  });
  assert.deepEqual(canRoleAccessPath('B2B', '/admin'), {
    allowed: false,
    redirectTo: '/',
  });
  assert.deepEqual(canRoleAccessPath('B2B', '/manager'), {
    allowed: false,
    redirectTo: '/',
  });

  // ADMIN and BRANCH_MANAGER cannot enter /staff
  assert.deepEqual(canRoleAccessPath('ADMIN', '/staff'), {
    allowed: false,
    redirectTo: '/admin',
  });
  assert.deepEqual(canRoleAccessPath('BRANCH_MANAGER', '/staff'), {
    allowed: false,
    redirectTo: '/manager',
  });

  // Branch assignment requirement
  assert.equal(requiresBranchAssignment('STAFF'), true);
  assert.equal(requiresBranchAssignment('BRANCH_MANAGER'), true);
  assert.equal(requiresBranchAssignment('B2B'), false);
  assert.equal(requiresBranchAssignment('CUSTOMER'), false);
  assert.equal(requiresBranchAssignment('ADMIN'), false);
});

test('posCart blocks out-of-stock products and clamps quantity to available branch stock', () => {
  const sampleProduct = {
    productId: 'p1',
    name: 'Bánh Mì Kem Tươi',
    sku: 'CB-01',
    unitPrice: 35000,
    availableQty: 0,
  };

  const outRes = addPosCartItem([], sampleProduct);
  assert.equal(outRes.status, 'OUT_OF_STOCK');
  assert.equal(outRes.items.length, 0);

  const inStockProduct = { ...sampleProduct, availableQty: 3 };
  const added1 = addPosCartItem([], inStockProduct);
  assert.equal(added1.status, 'ADDED');
  assert.equal(added1.items[0].quantity, 1);

  const updatedOver = updatePosCartItemQty(added1.items, 'p1', 10, 3);
  assert.equal(updatedOver.clamped, true);
  assert.equal(updatedOver.items[0].quantity, 3);

  const addedAtMax = addPosCartItem(updatedOver.items, inStockProduct);
  assert.equal(addedAtMax.status, 'MAX_REACHED');
  assert.equal(addedAtMax.items[0].quantity, 3);

  const removed = updatePosCartItemQty(updatedOver.items, 'p1', 0, 3);
  assert.equal(removed.items.length, 0);
});

test('FE-5 services call exact BE-5 endpoints for changePassword, RFQ approve, POS, sales & stock reports', async () => {
  const origPost = api.post;
  const origGet = api.get;
  const origPatch = api.patch;
  const calls: Array<{ method: string; url: string; body?: unknown; params?: unknown }> = [];

  api.post = (async (url: string, body?: unknown) => {
    calls.push({ method: 'POST', url, body });
    if (url === API_ENDPOINTS.AUTH.CHANGE_PASSWORD) {
      return { data: { message: 'Password updated', user: { id: 'u1', mustChangePassword: false } } };
    }
    if (url === API_ENDPOINTS.B2B_RFQ.APPROVE('rfq-1')) {
      return { data: { rfq: { id: 'rfq-1', status: 'WON' }, tempPassword: 'Temp#1234' } };
    }
    if (url === API_ENDPOINTS.STAFF.POS_ORDERS) {
      return { data: { id: 'ord-pos-1', orderCode: 'POS-001', totalAmount: 70000 } };
    }
    return { data: { id: 'sr-1', status: 'NEW', items: [] } };
  }) as typeof api.post;

  api.get = (async (url: string, config?: { params?: unknown }) => {
    calls.push({ method: 'GET', url, params: config?.params });
    if (url === API_ENDPOINTS.STAFF.SALES_REPORT) {
      return {
        data: {
          branchId: 'b1',
          range: { from: '2026-12-16', to: '2026-12-16' },
          summary: {
            totalOrders: 2,
            totalRevenue: 140000,
            totalItemsSold: 4,
            paymentMethodBreakdown: {
              CASH: { orders: 1, revenue: 70000 },
              BANK_TRANSFER: { orders: 1, revenue: 70000 },
            },
          },
          productsSold: [],
        },
      };
    }
    return {
      data: {
        data: [{ id: 'sr-1', status: 'NEW', items: [] }],
        meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
      },
    };
  }) as typeof api.get;

  api.patch = (async (url: string, body?: unknown) => {
    calls.push({ method: 'PATCH', url, body });
    return { data: { id: 'sr-1', status: 'READ', items: [] } };
  }) as typeof api.patch;

  try {
    const pwRes = await authService.changePassword({
      currentPassword: 'TempPassword1!',
      newPassword: 'NewStrongPassword#2026',
    });
    assert.equal(pwRes.user?.mustChangePassword, false);

    const approveRes = await b2bRfqService.approve('rfq-1', {
      adminNote: 'Approved for Q4 wholesale',
    });
    assert.equal(approveRes.rfq?.status, 'WON');

    const posOrder = await staffService.createPosOrder({
      items: [{ productId: 'p1', quantity: 2 }],
      paymentMethod: 'CASH',
      discountAmount: 0,
    });
    assert.equal(posOrder.orderCode, 'POS-001');

    const sales = await staffService.getSalesReport({ date: '2026-12-16' });
    assert.equal(sales.summary.totalOrders, 2);

    const createdReport = await staffService.createStockReport({
      items: [{ productId: 'p1', remainingQty: 5, restockQty: 20 }],
      note: 'End of morning shift',
    });
    assert.equal(createdReport.status, 'NEW');

    const listRes = await staffService.listStockReports({ status: 'NEW', page: 1, limit: 10 });
    assert.equal(listRes.meta.total, 1);

    const readRes = await staffService.markStockReportRead('sr-1');
    assert.equal(readRes.status, 'READ');

    assert.deepEqual(
      calls.map((c) => `${c.method} ${c.url}`),
      [
        'POST /auth/change-password',
        'POST /b2b-rfq/rfq-1/approve',
        'POST /staff/pos-orders',
        'GET /staff/reports/sales',
        'POST /staff/stock-reports',
        'GET /staff/stock-reports',
        'PATCH /staff/stock-reports/sr-1/read',
      ]
    );
  } finally {
    api.post = origPost;
    api.get = origGet;
    api.patch = origPatch;
  }
});
