import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { api } from '@/api/axios';
import { analyticsService } from '@/services/analyticsService';
import { orderService } from '@/services/orderService';
import { productService } from '@/services/productService';
import {
  resolveCartItemPricing,
  resolveOrderSource,
  resolveProductPricing,
} from '@/utils/b2bPricing';
import { vi } from '@/i18n/vi';
import { en } from '@/i18n/en';

describe('Mục 6 — B2B Wholesale Pricing, Order Source & Revenue Source Filter', () => {
  it('resolveProductPricing shows BE wholesale price + strikethrough retail ONLY for B2B role and never leaks to CUSTOMER/guest', () => {
    const productFromBe = {
      price: 28000,
      wholesalePrice: null,
      effectiveWholesalePrice: 23800,
    };

    // B2B user sees wholesale price + retail strikethrough
    const b2bView = resolveProductPricing(productFromBe, 'B2B');
    assert.equal(b2bView.displayPrice, 23800);
    assert.equal(b2bView.retailPrice, 28000);
    assert.equal(b2bView.isWholesale, true);
    assert.equal(b2bView.showRetailStrikethrough, true);

    // Custom wholesalePrice override when BE returns wholesalePrice directly
    const customWholesaleProd = {
      price: 24000,
      retailPrice: 30000,
      wholesalePrice: 24000,
    };
    const b2bOverrideView = resolveProductPricing(customWholesaleProd, 'B2B');
    assert.equal(b2bOverrideView.displayPrice, 24000);
    assert.equal(b2bOverrideView.retailPrice, 30000);
    assert.equal(b2bOverrideView.isWholesale, true);
    assert.equal(b2bOverrideView.showRetailStrikethrough, true);

    // B2B user never gets client-invented discount if BE did not return wholesale fields
    const unhydratedProd = { price: 28000 };
    const b2bNoWholesaleYet = resolveProductPricing(unhydratedProd, 'B2B');
    assert.equal(b2bNoWholesaleYet.displayPrice, 28000);
    assert.equal(b2bNoWholesaleYet.isWholesale, false);

    // Guest / CUSTOMER NEVER sees wholesale price even if object carries wholesale fields
    for (const nonB2bRole of [undefined, null, 'CUSTOMER', 'STAFF']) {
      const guestView = resolveProductPricing(productFromBe, nonB2bRole);
      assert.equal(guestView.displayPrice, 28000);
      assert.equal(guestView.retailPrice, 28000);
      assert.equal(guestView.isWholesale, false);
      assert.equal(guestView.showRetailStrikethrough, false);

      const guestView2 = resolveProductPricing(customWholesaleProd, nonB2bRole);
      assert.equal(guestView2.displayPrice, 30000);
      assert.equal(guestView2.isWholesale, false);
    }
  });

  it('resolveCartItemPricing prevents stale wholesale price leak after B2B user logs out', () => {
    const storedB2bCartItem = {
      price: 23800,
      retailPrice: 28000,
      wholesalePrice: 23800,
    };

    const whileB2b = resolveCartItemPricing(storedB2bCartItem, 'B2B');
    assert.equal(whileB2b.displayPrice, 23800);
    assert.equal(whileB2b.retailPrice, 28000);
    assert.equal(whileB2b.isWholesale, true);

    const afterLogout = resolveCartItemPricing(storedB2bCartItem, null);
    assert.equal(afterLogout.displayPrice, 28000);
    assert.equal(afterLogout.isWholesale, false);
    assert.equal(afterLogout.showRetailStrikethrough, false);
  });

  it('resolveOrderSource normalizes explicit source and safely infers legacy POS/RETAIL', () => {
    assert.equal(resolveOrderSource({ source: 'B2B' }), 'B2B');
    assert.equal(resolveOrderSource({ source: 'POS' }), 'POS');
    assert.equal(resolveOrderSource({ source: 'RETAIL' }), 'RETAIL');
    assert.equal(resolveOrderSource({ staffId: 'staff-1' }), 'POS');
    assert.equal(resolveOrderSource({ staffId: null }), 'RETAIL');
  });

  it('analyticsService.getAdminOverview forwards range + source and parses sourceBreakdown + channel revenueSeries', async () => {
    const origGet = api.get;
    let capturedUrl = '';
    let capturedParams: Record<string, unknown> | undefined;

    api.get = (async (url: string, config?: { params?: Record<string, unknown> }) => {
      capturedUrl = url;
      capturedParams = config?.params;
      return {
        data: {
          range: '30d',
          sourceFilter: 'all',
          revenueCriteria:
            'PAID_OR_DELIVERED_OR_ACTIVE_COD_PICKUP_EXCLUDING_CANCELLED_AND_UNPAID_BANK_TRANSFER',
          periodComparison: {
            currentRevenue: 1500000,
            previousRevenue: 1000000,
            revenueGrowthPct: 50,
            currentOrders: 6,
            previousOrders: 4,
            ordersGrowthPct: 50,
          },
          sourceBreakdown: {
            all: { revenue: 1500000, paidRevenue: 1500000, orders: 6, completedOrders: 5 },
            retail: { revenue: 500000, paidRevenue: 500000, orders: 3, completedOrders: 2 },
            pos: { revenue: 300000, paidRevenue: 300000, orders: 2, completedOrders: 2 },
            b2b: { revenue: 700000, paidRevenue: 700000, orders: 1, completedOrders: 1 },
          },
          kpis: {
            totalRevenue: 1500000,
            totalOrders: 6,
            averageOrderValue: 250000,
            totalVisits: 200,
            conversionRate: 3,
            expiringSoonBatchesCount: 2,
            expiredBatchesCount: 1,
          },
          revenueSeries: [
            {
              date: '2026-12-20',
              revenue: 1500000,
              paidRevenue: 1500000,
              orders: 6,
              retailRevenue: 500000,
              posRevenue: 300000,
              b2bRevenue: 700000,
              retailOrders: 3,
              posOrders: 2,
              b2bOrders: 1,
            },
          ],
          branchComparison: [],
          categoryBreakdown: [],
          trafficSeries: [],
          topProducts: [],
        },
      };
    }) as typeof api.get;

    try {
      const res = await analyticsService.getAdminOverview({ days: 30, source: 'all' });
      assert.equal(capturedUrl, '/analytics/admin-overview');
      assert.equal(capturedParams?.range, '30d');
      assert.equal(capturedParams?.source, 'all');
      assert.equal(res.sourceFilter, 'all');
      assert.equal(
        res.revenueCriteria,
        'PAID_OR_DELIVERED_OR_ACTIVE_COD_PICKUP_EXCLUDING_CANCELLED_AND_UNPAID_BANK_TRANSFER'
      );
      assert.equal(res.kpis.totalRevenue, 1500000);
      assert.equal(res.kpis.revenueGrowth, 50);
      assert.equal(res.kpis.ordersGrowth, 50);
      assert.equal(res.kpis.expiringBatchesCount, 2);
      assert.equal(res.sourceBreakdown?.b2b.revenue, 700000);
      assert.equal(res.dailyRevenue[0]?.retailRevenue, 500000);
      assert.equal(res.dailyRevenue[0]?.posRevenue, 300000);
      assert.equal(res.dailyRevenue[0]?.b2bRevenue, 700000);
      // Sum check: All = Retail + POS + B2B
      assert.equal(
        res.sourceBreakdown!.all.revenue,
        res.sourceBreakdown!.retail.revenue +
          res.sourceBreakdown!.pos.revenue +
          res.sourceBreakdown!.b2b.revenue
      );
    } finally {
      api.get = origGet;
    }
  });

  it('orderService.getAllPaged forwards source filter and productService.getAdminAll calls /products/admin', async () => {
    const origGet = api.get;
    const calls: Array<{ url: string; params?: Record<string, unknown> }> = [];

    api.get = (async (url: string, config?: { params?: Record<string, unknown> }) => {
      calls.push({ url, params: config?.params });
      if (url === '/orders') {
        return {
          data: {
            data: [],
            meta: {
              total: 0,
              page: 1,
              limit: 10,
              totalPages: 1,
              statusCounts: { ALL: 0 },
              sourceCounts: { ALL: 5, RETAIL: 2, POS: 2, B2B: 1 },
              pendingOrders: [],
            },
          },
        };
      }
      return {
        data: {
          data: [],
          meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
        },
      };
    }) as typeof api.get;

    try {
      const ordersRes = await orderService.getAllPaged({
        source: 'B2B',
        page: 1,
        limit: 10,
      });
      assert.equal(calls[0]?.url, '/orders');
      assert.equal(calls[0]?.params?.source, 'B2B');
      assert.equal(ordersRes.meta.sourceCounts?.B2B, 1);

      await productService.getAdminAll({ page: 1, limit: 10 });
      assert.equal(calls[1]?.url, '/products/admin');
    } finally {
      api.get = origGet;
    }
  });

  it('i18n VI & EN include required B2B wholesale & source filter labels', () => {
    assert.equal(vi.b2bRevenue.wholesaleBadge, 'Giá sỉ');
    assert.equal(vi.b2bRevenue.sourceRetail, 'Khách lẻ');
    assert.equal(vi.b2bRevenue.sourcePos, 'POS');
    assert.equal(vi.b2bRevenue.sourceB2b, 'B2B');
    assert.ok(en.b2bRevenue.wholesaleBadge.length > 0);
    assert.ok(en.b2bRevenue.sourceRetail.length > 0);
  });
});
