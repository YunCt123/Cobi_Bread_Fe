import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { inventoryService } from '@/services/inventoryService';
import { b2bRfqService } from '@/services/b2bRfqService';
import { authService } from '@/services/authService';
import { orderService } from '@/services/orderService';
import { analyticsService } from '@/services/analyticsService';
import {
  useB2bQuoteStore,
  deriveInterestsFromQuoteItems,
  buildRfqItemsPayload,
} from '@/stores/b2bQuote.store';
import type { Product } from '@/types/product';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-1',
    sku: 'CB-FRZ-001',
    name: 'Croissant Bơ Pháp Đông Lạnh',
    nameEn: 'Frozen French Butter Croissant',
    slug: 'croissant-bo-phap-dong-lanh',
    categoryId: 'cat-frozen',
    category: {
      id: 'cat-frozen',
      name: 'Bánh Mì Đông Lạnh B2B',
      nameEn: 'Frozen B2B Bread',
      slug: 'banh-mi-dong-lanh-b2b',
    },
    price: 24000,
    netWeightG: 65,
    storageType: 'FROZEN',
    shelfLifeChilledDays: 3,
    shelfLifeFrozenDays: 180,
    isB2b: true,
    isActive: true,
    ingredients: 'Bột mì, bơ Pháp, sữa tươi',
    description: 'Bánh croissant đông lạnh B2B',
    images: ['/cobi/products/croissant.jpg'],
    ...overrides,
  };
}

describe('Phase 2 Contracts & Stores Tests (FE-1 through FE-6)', () => {
  it('FE-1: inventoryService.disposeBatch and getAlerts match BE-1 contract', async () => {
    const origPost = api.post;
    const origGet = api.get;
    let postUrl = '';
    let postBody: unknown = null;
    let getUrl = '';
    let getParams: unknown = null;

    api.post = (async (url: string, body?: unknown) => {
      postUrl = url;
      postBody = body;
      return {
        data: {
          id: 'batch-exp-1',
          batchCode: 'BATCH-EXP-01',
          status: 'DISPOSED',
          disposalReason: 'Hết hạn bảo quản lạnh quá 24h',
          disposedAt: '2026-12-10T08:00:00.000Z',
        },
      };
    }) as typeof api.post;

    api.get = (async (url: string, config?: { params?: unknown }) => {
      getUrl = url;
      getParams = config?.params;
      return {
        data: {
          generatedAt: '2026-12-10T08:00:00.000Z',
          expiringBatches: [],
          expiredBatches: [
            {
              id: 'batch-exp-1',
              branchId: 'branch-1',
              productId: 'prod-1',
              batchCode: 'BATCH-EXP-01',
              quantity: 12,
              status: 'EXPIRED',
              manufacturedAt: '2026-12-01T00:00:00.000Z',
              expiresAt: '2026-12-09T00:00:00.000Z',
            },
          ],
          lowStockProducts: [],
        },
      };
    }) as typeof api.get;

    try {
      const disposed = await inventoryService.disposeBatch(
        'batch-exp-1',
        'Hết hạn bảo quản lạnh quá 24h'
      );
      assert.equal(postUrl, API_ENDPOINTS.INVENTORY.DISPOSE_BATCH('batch-exp-1'));
      assert.deepEqual(postBody, { reason: 'Hết hạn bảo quản lạnh quá 24h' });
      assert.equal(disposed.status, 'DISPOSED');
      assert.equal(disposed.disposalReason, 'Hết hạn bảo quản lạnh quá 24h');

      const alerts = await inventoryService.getAlerts('branch-1');
      assert.equal(getUrl, API_ENDPOINTS.INVENTORY.ALERTS);
      assert.deepEqual(getParams, { branchId: 'branch-1' });
      assert.equal(alerts.expiredBatches.length, 1);
      assert.equal(alerts.expiredBatches[0].status, 'EXPIRED');
    } finally {
      api.post = origPost;
      api.get = origGet;
    }
  });

  it('FE-2: useB2bQuoteStore supports multi-select toggle, quantity update, and RFQ items payload', async () => {
    useB2bQuoteStore.getState().clearItems();

    const p1 = makeProduct({ id: 'p1', sku: 'CB-01' });
    const p2 = makeProduct({
      id: 'p2',
      sku: 'CB-02',
      name: 'Bánh Mì Kem Tươi Sữa',
      nameEn: 'Milk Cream Bread',
      categoryId: 'cat-cream',
      category: {
        id: 'cat-cream',
        name: 'Bánh Mì Kem Tươi',
        nameEn: 'Fresh Cream Bread',
        slug: 'banh-mi-kem-tuoi',
      },
    });

    // Select two products without navigating
    useB2bQuoteStore.getState().toggleItem(p1);
    useB2bQuoteStore.getState().toggleItem(p2);
    assert.equal(useB2bQuoteStore.getState().items.length, 2);

    // Update quantity
    useB2bQuoteStore.getState().updateQuantity('p1', 150);
    assert.equal(useB2bQuoteStore.getState().items[0].quantity, 150);

    // Derive category interests (VI & EN)
    const viInterests = deriveInterestsFromQuoteItems(useB2bQuoteStore.getState().items, 'vi');
    assert.deepEqual(viInterests, ['Bánh Mì Đông Lạnh B2B', 'Bánh Mì Kem Tươi']);

    const enInterests = deriveInterestsFromQuoteItems(useB2bQuoteStore.getState().items, 'en');
    assert.deepEqual(enInterests, ['Frozen B2B Bread', 'Fresh Cream Bread']);

    // Build RFQ items payload
    const itemsPayload = buildRfqItemsPayload(useB2bQuoteStore.getState().items);
    assert.deepEqual(itemsPayload, [
      { productId: 'p1', quantity: 150 },
      { productId: 'p2', quantity: 50 },
    ]);

    // Toggle p1 again removes it
    useB2bQuoteStore.getState().toggleItem(p1);
    assert.equal(useB2bQuoteStore.getState().items.length, 1);
    assert.equal(useB2bQuoteStore.getState().items[0].productId, 'p2');

    // Verify b2bRfqService.create sends items alongside productInterests
    const origPost = api.post;
    let sentBody: Record<string, unknown> = {};
    api.post = (async (_url: string, body?: unknown) => {
      sentBody = (body || {}) as Record<string, unknown>;
      return {
        data: {
          id: 'rfq-items-1',
          rfqCode: 'RFQ-2026-0999',
          status: 'NEW',
          createdAt: '2026-12-10T08:00:00.000Z',
          ...sentBody,
        },
      };
    }) as typeof api.post;

    try {
      await b2bRfqService.create({
        companyName: 'Saigon Cafe Chain',
        contactName: 'Lê Minh',
        email: 'minh@saigoncafe.vn',
        phone: '0901234567',
        businessType: 'CAFE',
        expectedVolume: '1.000 bánh/tháng',
        productInterests: viInterests,
        items: itemsPayload,
      });
      assert.deepEqual(sentBody.items, [
        { productId: 'p1', quantity: 150 },
        { productId: 'p2', quantity: 50 },
      ]);
      assert.deepEqual(sentBody.productInterests, ['Bánh Mì Đông Lạnh B2B', 'Bánh Mì Kem Tươi']);
    } finally {
      api.post = origPost;
      useB2bQuoteStore.getState().clearItems();
    }
  });

  it('FE-3: authService.register forwards trimmed phone directly to POST /auth/register', async () => {
    const origPost = api.post;
    let postedUrl = '';
    let postedBody: Record<string, unknown> = {};

    api.post = (async (url: string, body?: unknown) => {
      postedUrl = url;
      postedBody = (body || {}) as Record<string, unknown>;
      return {
        data: {
          accessToken: 'jwt-123',
          user: {
            id: 'u-1',
            email: 'new@cobibread.vn',
            fullName: 'Nguyễn Văn A',
            phone: '0909888777',
            role: 'CUSTOMER',
          },
        },
      };
    }) as typeof api.post;

    try {
      const res = await authService.register({
        fullName: 'Nguyễn Văn A',
        email: 'new@cobibread.vn',
        password: 'Password123!',
        phone: '0909888777',
      });
      assert.equal(postedUrl, API_ENDPOINTS.AUTH.REGISTER);
      assert.equal(postedBody.phone, '0909888777');
      assert.equal(res.user.phone, '0909888777');
    } finally {
      api.post = origPost;
    }
  });

  it('FE-4 & FE-6: analyticsService trusts BE topProducts order (quantitySold DESC) without fabricating data', async () => {
    const origGet = api.get;
    api.get = (async (url: string) => {
      if (url === API_ENDPOINTS.ANALYTICS.ADMIN_OVERVIEW) {
        return {
          data: {
            days: 30,
            topProductsCriteria: 'DELIVERED_OR_PAID_EXCLUDING_CANCELLED_BY_QUANTITY_DESC',
            kpis: {
              totalRevenue: 1500000,
              revenueGrowth: 12.5,
              totalOrders: 15,
              ordersGrowth: 5.0,
              aov: 100000,
              totalVisitors: 250,
              conversionRate: 6.0,
              expiringBatchesCount: 2,
              expiredBatchesCount: 3,
              completedOrdersCount: 10,
              paidOrdersCount: 12,
              cancelledOrdersCount: 1,
            },
            revenueSeries: [
              {
                date: '2026-12-09',
                label: '09/12',
                revenue: 500000,
                paidRevenue: 500000,
                orders: 5,
                completedOrders: 4,
              },
            ],
            branchComparison: [
              {
                branchId: 'b-1',
                branchName: 'Cobi Q7',
                region: 'Hồ Chí Minh',
                revenue: 1500000,
                orders: 15,
              },
            ],
            categoryBreakdown: [
              {
                categoryId: 'c-1',
                name: 'Bánh Mì Kem Tươi',
                revenue: 1500000,
                percentage: 100,
              },
            ],
            orderStatusBreakdown: [{ status: 'DELIVERED', count: 10 }],
            paymentMethodBreakdown: [{ method: 'COD', count: 10, revenue: 1000000 }],
            trafficSeries: [{ date: '2026-12-09', label: '09/12', visitors: 250, orders: 5 }],
            topProducts: [
              {
                productId: 'p-qty-first',
                sku: 'CB-01',
                name: 'Bánh Bơ Đường',
                storageType: 'FRESH',
                quantitySold: 40,
                revenue: 600000,
              },
              {
                productId: 'p-rev-higher',
                sku: 'CB-02',
                name: 'Bánh Croissant Set',
                storageType: 'FROZEN',
                quantitySold: 10,
                revenue: 900000,
              },
            ],
          },
        };
      }
      return { data: [] };
    }) as typeof api.get;

    try {
      const overview = await analyticsService.getAdminOverview(30);
      assert.equal(
        overview.topProductsCriteria,
        'DELIVERED_OR_PAID_EXCLUDING_CANCELLED_BY_QUANTITY_DESC'
      );
      // MUST preserve BE order (p-qty-first first, NOT re-sorted by revenue!)
      assert.equal(overview.topProducts.length, 2);
      assert.equal(overview.topProducts[0].productId, 'p-qty-first');
      assert.equal(overview.topProducts[0].unitsSold, 40);
      assert.equal(overview.topProducts[1].productId, 'p-rev-higher');
      assert.equal(overview.kpis.expiredBatchesCount, 3);
      assert.equal(overview.orderStatusBreakdown?.length, 1);
      assert.equal(overview.paymentMethodBreakdown?.length, 1);
    } finally {
      api.get = origGet;
    }
  });

  it('FE-5 & FE-6: orderService supports VNPAY endpoints and GET /orders/:id/packing-slip', async () => {
    const origPost = api.post;
    const origGet = api.get;
    const calls: string[] = [];

    api.post = (async (url: string) => {
      calls.push(`POST ${url}`);
      return {
        data: {
          paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=ORD-1',
          txnRef: 'ORD-1',
          orderId: 'order-1',
          orderCode: 'CB-2026-001',
          amount: 120000,
          expiresAt: '2026-12-10T09:00:00.000Z',
        },
      };
    }) as typeof api.post;

    api.get = (async (url: string) => {
      calls.push(`GET ${url}`);
      if (url === API_ENDPOINTS.ORDERS.PAYMENT_INFO('order-1')) {
        return {
          data: {
            orderId: 'order-1',
            orderCode: 'CB-2026-001',
            paymentMethod: 'BANK_TRANSFER',
            paymentStatus: 'PAID',
            orderStatus: 'PAID',
            totalAmount: 120000,
            paidAt: '2026-12-10T08:15:00.000Z',
            paymentReference: '14567890',
          },
        };
      }
      if (url === API_ENDPOINTS.PAYMENTS.VNPAY_VERIFY_RETURN) {
        return {
          data: {
            isValidSignature: true,
            isSuccess: true,
            orderId: 'order-1',
            orderCode: 'CB-2026-001',
            paymentStatus: 'PAID',
            responseCode: '00',
          },
        };
      }
      return {
        data: {
          orderId: 'order-1',
          orderCode: 'CB-2026-001',
          subtotal: 120000,
          totalItems: 3,
          items: [],
        },
      };
    }) as typeof api.get;

    try {
      const payRes = await orderService.createVnpayPayment('order-1');
      assert.equal(payRes.orderCode, 'CB-2026-001');
      assert.ok(payRes.paymentUrl.includes('vnpayment.vn'));

      const payInfo = await orderService.getPaymentInfo('order-1');
      assert.equal(payInfo.paymentStatus, 'PAID');
      assert.equal(payInfo.paymentReference, '14567890');

      const verifyRes = await orderService.verifyVnpayReturn({ vnp_ResponseCode: '00' });
      assert.equal(verifyRes.isSuccess, true);

      const slip = await orderService.getPackingSlip('order-1');
      assert.equal(slip.orderCode, 'CB-2026-001');

      assert.deepEqual(calls, [
        'POST /orders/order-1/pay/vnpay',
        'GET /orders/order-1/payment-info',
        'GET /payments/vnpay/verify-return',
        'GET /orders/order-1/packing-slip',
      ]);
    } finally {
      api.post = origPost;
      api.get = origGet;
    }
  });
});
