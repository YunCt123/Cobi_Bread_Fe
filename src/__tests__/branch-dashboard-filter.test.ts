import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { api } from '@/api/axios';
import { analyticsService } from '@/services/analyticsService';
import {
  buildDashboardScopeQuery,
  formatDashboardScopeLabel,
  parseDashboardScope,
} from '@/utils/dashboardScope';
import { vi } from '@/i18n/vi';
import { en } from '@/i18n/en';

describe('Mục 7 — Admin Dashboard Branch Filter, URL Persistence & Combined Scope', () => {
  it('parseDashboardScope parses URL query params and falls back to stored session scope cleanly', () => {
    const fromUrl = parseDashboardScope(
      new URLSearchParams('branchId=branch-uuid-1&source=pos&range=7d')
    );
    assert.deepEqual(fromUrl, {
      branchId: 'branch-uuid-1',
      source: 'pos',
      days: 7,
    });

    // Supports ?days=90 as well as ?range=90d and sanitizes invalid source
    const sanitized = parseDashboardScope(
      new URLSearchParams('branchId=all&source=INVALID&days=90')
    );
    assert.deepEqual(sanitized, {
      branchId: 'all',
      source: 'all',
      days: 90,
    });

    // Restores from sessionStorage when URL has no explicit params
    const fromSession = parseDashboardScope(new URLSearchParams(''), {
      branchId: 'branch-q7',
      source: 'b2b',
      days: 30,
    });
    assert.deepEqual(fromSession, {
      branchId: 'branch-q7',
      source: 'b2b',
      days: 30,
    });
  });

  it('buildDashboardScopeQuery serializes shareable URL query string deterministically', () => {
    const qs = buildDashboardScopeQuery({
      branchId: '7def3842-0cc6-4acf-8f23-dbafc5626786',
      source: 'pos',
      days: 30,
    });
    assert.equal(
      qs,
      'branchId=7def3842-0cc6-4acf-8f23-dbafc5626786&source=pos&range=30d'
    );

    const defaultQs = buildDashboardScopeQuery({
      branchId: 'all',
      source: 'all',
      days: 30,
    });
    assert.equal(defaultQs, 'branchId=all&source=all&range=30d');
  });

  it('formatDashboardScopeLabel formats clear combined scope badge (e.g. "Cobi Bread Tower · POS")', () => {
    const labels = {
      all: 'Tất cả',
      retail: 'Khách lẻ',
      pos: 'POS',
      b2b: 'B2B',
    };

    assert.equal(
      formatDashboardScopeLabel({
        branchId: 'b1',
        branchName: 'Cobi Bread Tower',
        source: 'pos',
        allBranchesLabel: 'Tất cả chi nhánh',
        sourceLabels: labels,
      }),
      'Cobi Bread Tower · POS'
    );

    assert.equal(
      formatDashboardScopeLabel({
        branchId: 'all',
        branchName: null,
        source: 'all',
        allBranchesLabel: 'Tất cả chi nhánh',
        sourceLabels: labels,
      }),
      'Tất cả chi nhánh'
    );

    assert.equal(
      formatDashboardScopeLabel({
        branchId: 'all',
        branchName: null,
        source: 'b2b',
        allBranchesLabel: 'Tất cả chi nhánh',
        sourceLabels: labels,
      }),
      'Tất cả chi nhánh · B2B'
    );
  });

  it('analyticsService.getAdminOverview sends single request with combined branchId + source + range and maps recentOrders + inventoryAlerts', async () => {
    const origGet = api.get;
    let callCount = 0;
    let capturedParams: Record<string, unknown> | undefined;

    api.get = (async (_url: string, config?: { params?: Record<string, unknown> }) => {
      callCount += 1;
      capturedParams = config?.params;
      return {
        data: {
          range: '7d',
          branchId: 'branch-tower',
          branchName: 'Cobi Bread Tower',
          sourceFilter: 'pos',
          kpis: {
            totalRevenue: 420000,
            totalOrders: 3,
            averageOrderValue: 140000,
            totalVisits: 120,
            conversionRate: 2.5,
            expiringSoonBatchesCount: 1,
            expiredBatchesCount: 0,
          },
          revenueSeries: [],
          branchComparison: [],
          categoryBreakdown: [],
          trafficSeries: [],
          topProducts: [],
          recentOrders: [
            {
              id: 'ord-1',
              orderCode: 'CB-POS-001',
              source: 'POS',
              status: 'DELIVERED',
              paymentMethod: 'CASH',
              paymentStatus: 'PAID',
              deliveryType: 'PICKUP',
              totalAmount: 140000,
              branchId: 'branch-tower',
              branchName: 'Cobi Bread Tower',
              customerName: 'Khách tại quầy',
              createdAt: '2026-12-20T09:00:00.000Z',
            },
          ],
          inventoryAlerts: {
            expiringSoonBatches: [
              {
                id: 'batch-1',
                batchCode: 'LOT-2012',
                quantity: 8,
                expiresAt: '2026-12-21T12:00:00.000Z',
                branchId: 'branch-tower',
                branchName: 'Cobi Bread Tower',
                productName: 'Bánh Sừng Bò Bơ Pháp',
              },
            ],
            expiredBatches: [],
          },
        },
      };
    }) as typeof api.get;

    try {
      const res = await analyticsService.getAdminOverview({
        days: 7,
        branchId: 'branch-tower',
        source: 'pos',
      });
      assert.equal(callCount, 1);
      assert.equal(capturedParams?.branchId, 'branch-tower');
      assert.equal(capturedParams?.source, 'pos');
      assert.equal(capturedParams?.range, '7d');
      assert.equal(res.branchId, 'branch-tower');
      assert.equal(res.branchName, 'Cobi Bread Tower');
      assert.equal(res.recentOrders?.length, 1);
      assert.equal(res.recentOrders?.[0]?.orderCode, 'CB-POS-001');
      assert.equal(res.inventoryAlerts?.expiringSoonBatches.length, 1);
      assert.equal(res.inventoryAlerts?.expiringSoonBatches[0]?.batchCode, 'LOT-2012');
    } finally {
      api.get = origGet;
    }
  });

  it('i18n VI & EN include branch dashboard scope labels', () => {
    assert.equal(vi.branchDashboard.allBranches, 'Tất cả chi nhánh');
    assert.equal(en.branchDashboard.allBranches, 'All Branches');
  });
});
