import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import type {
  AdminOverviewAnalytics,
  BranchOverviewAnalytics,
  OrderStatusBreakdownItem,
  PaymentMethodBreakdownItem,
  RevenueSeriesPoint,
  TopProductMetric,
} from '@/types/analytics';
import type { StorageType } from '@/types/product';

type RawRecord = Record<string, unknown>;

function asRecord(val: unknown): RawRecord | null {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as RawRecord) : null;
}

function asRecordArray(val: unknown): RawRecord[] {
  return Array.isArray(val)
    ? val.filter((item): item is RawRecord => Boolean(item && typeof item === 'object'))
    : [];
}

function toSafeNum(val: unknown, fallback = 0): number {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function unwrapPayload(data: unknown): RawRecord {
  const rec = asRecord(data);
  if (rec && 'data' in rec) {
    const inner = asRecord(rec.data);
    if (inner) return inner;
  }
  return rec ?? {};
}

function formatDateLabel(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}`;
  }
  return isoDate;
}

function mapRevenueSeries(rawList: RawRecord[]): RevenueSeriesPoint[] {
  return rawList.map((r) => {
    const date = typeof r.date === 'string' ? r.date.slice(0, 10) : '';
    const label = typeof r.label === 'string' && r.label ? r.label : formatDateLabel(date);
    return {
      date,
      label,
      revenue: toSafeNum(r.revenue ?? r.totalRevenue, 0),
      paidRevenue: r.paidRevenue !== undefined ? toSafeNum(r.paidRevenue, 0) : undefined,
      orders: toSafeNum(r.orders ?? r.ordersCount ?? r.orderCount, 0),
      completedOrders:
        r.completedOrders !== undefined ? toSafeNum(r.completedOrders, 0) : undefined,
    };
  });
}

function mapTopProducts(rawList: RawRecord[]): TopProductMetric[] {
  // Strictly preserve backend ranking order (DELIVERED_OR_PAID_EXCLUDING_CANCELLED_BY_QUANTITY_DESC)
  return rawList.slice(0, 5).map((rt) => {
    const qty = toSafeNum(
      rt.quantitySold ?? rt.unitsSold ?? rt.totalSold ?? rt.quantity,
      0
    );
    const images = rt.images;
    const resolvedImage =
      typeof rt.image === 'string' && rt.image
        ? rt.image
        : Array.isArray(images) && typeof images[0] === 'string'
        ? images[0]
        : undefined;
    return {
      productId: String(rt.productId ?? rt.id ?? ''),
      sku: String(rt.sku ?? ''),
      name: String(rt.name ?? rt.productName ?? ''),
      nameEn: typeof rt.nameEn === 'string' ? rt.nameEn : null,
      storageType: (rt.storageType as StorageType) || 'FRESH',
      unitsSold: qty,
      quantitySold: qty,
      revenue: toSafeNum(rt.revenue ?? rt.totalRevenue, 0),
      image: resolvedImage,
    };
  });
}

function mapOrderStatusBreakdown(rawList: RawRecord[]): OrderStatusBreakdownItem[] {
  return rawList.map((r) => ({
    status: String(r.status ?? ''),
    count: toSafeNum(r.count ?? r.orders, 0),
    revenue: r.revenue !== undefined ? toSafeNum(r.revenue, 0) : undefined,
  }));
}

function mapPaymentMethodBreakdown(rawList: RawRecord[]): PaymentMethodBreakdownItem[] {
  return rawList.map((r) => ({
    method: String(r.method ?? r.paymentMethod ?? ''),
    count: toSafeNum(r.count ?? r.orders, 0),
    revenue: r.revenue !== undefined ? toSafeNum(r.revenue, 0) : undefined,
  }));
}

export const analyticsService = {
  trackVisit: async (payload: {
    path: string;
    sessionId: string;
    referrer?: string;
    locale?: string;
  }): Promise<{ ok: boolean }> => {
    try {
      await api.post(API_ENDPOINTS.ANALYTICS.TRACK_VISIT, payload);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  },

  getAdminOverview: async (days = 30): Promise<AdminOverviewAnalytics> => {
    const { data } = await api.get<unknown>(API_ENDPOINTS.ANALYTICS.ADMIN_OVERVIEW, {
      params: { days },
    });
    const raw = unwrapPayload(data);
    const rawCharts = asRecord(raw.charts);
    const rawKpis = asRecord(raw.kpis);

    const dailyRevenue = mapRevenueSeries(
      asRecordArray(
        raw.revenueSeries ?? raw.dailyRevenue ?? raw.revenueByDay ?? rawCharts?.dailyRevenue
      )
    );

    const rawTraffic = asRecordArray(
      raw.trafficSeries ?? raw.trafficAndOrders ?? rawCharts?.traffic
    );
    const trafficSeries = rawTraffic.map((r) => {
      const date = typeof r.date === 'string' ? r.date.slice(0, 10) : '';
      const label = typeof r.label === 'string' && r.label ? r.label : formatDateLabel(date);
      const visitors = toSafeNum(r.visitors ?? r.visits ?? r.traffic, 0);
      return {
        date,
        label,
        visitors,
        visits: visitors,
        orders: toSafeNum(r.orders ?? r.ordersCount, 0),
      };
    });

    const branchComparison = asRecordArray(
      raw.branchComparison ?? raw.revenueByBranch ?? raw.branches
    ).map((rb) => ({
      branchId: String(rb.branchId ?? rb.id ?? ''),
      branchName: String(rb.branchName ?? rb.name ?? ''),
      branchNameEn: typeof rb.branchNameEn === 'string' ? rb.branchNameEn : typeof rb.nameEn === 'string' ? rb.nameEn : null,
      city: typeof rb.city === 'string' ? rb.city : undefined,
      region: typeof rb.region === 'string' ? rb.region : null,
      revenue: toSafeNum(rb.revenue ?? rb.totalRevenue, 0),
      orders: toSafeNum(rb.orders ?? rb.ordersCount ?? rb.orderCount, 0),
    }));

    const categoryRevenue = asRecordArray(
      raw.categoryBreakdown ?? raw.categoryRevenue
    ).map((rc) => ({
      categoryId: String(rc.categoryId ?? rc.id ?? rc.name ?? ''),
      name: String(rc.name ?? rc.categoryName ?? ''),
      nameEn: typeof rc.nameEn === 'string' ? rc.nameEn : null,
      revenue: toSafeNum(rc.revenue ?? rc.totalRevenue, 0),
      percentage: toSafeNum(rc.percentage ?? rc.share, 0),
    }));

    const topProducts = mapTopProducts(asRecordArray(raw.topProducts));
    const orderStatusBreakdown = mapOrderStatusBreakdown(
      asRecordArray(raw.orderStatusBreakdown)
    );
    const paymentMethodBreakdown = mapPaymentMethodBreakdown(
      asRecordArray(raw.paymentMethodBreakdown)
    );

    const totalRevenue = toSafeNum(rawKpis?.totalRevenue ?? raw.totalRevenue, 0);
    const totalOrders = toSafeNum(rawKpis?.totalOrders ?? raw.totalOrders, 0);
    const totalVisitors = toSafeNum(
      rawKpis?.totalVisitors ?? rawKpis?.totalVisits ?? raw.totalVisitors ?? raw.totalVisits,
      0
    );
    const aov = toSafeNum(
      rawKpis?.aov ?? rawKpis?.averageOrderValue,
      totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0
    );
    const conversionRate = toSafeNum(
      rawKpis?.conversionRate,
      totalVisitors > 0 ? Number(((totalOrders / totalVisitors) * 100).toFixed(2)) : 0
    );

    return {
      days: toSafeNum(raw.days, days),
      topProductsCriteria:
        typeof raw.topProductsCriteria === 'string' ? raw.topProductsCriteria : undefined,
      kpis: {
        totalRevenue,
        revenueGrowth: toSafeNum(rawKpis?.revenueGrowth, 0),
        totalOrders,
        ordersGrowth: toSafeNum(rawKpis?.ordersGrowth, 0),
        aov,
        totalVisitors,
        totalVisits: totalVisitors,
        conversionRate,
        expiringBatchesCount: toSafeNum(rawKpis?.expiringBatchesCount, 0),
        expiredBatchesCount: toSafeNum(rawKpis?.expiredBatchesCount, 0),
        completedOrdersCount:
          rawKpis?.completedOrdersCount !== undefined
            ? toSafeNum(rawKpis.completedOrdersCount, 0)
            : undefined,
        paidOrdersCount:
          rawKpis?.paidOrdersCount !== undefined
            ? toSafeNum(rawKpis.paidOrdersCount, 0)
            : undefined,
        cancelledOrdersCount:
          rawKpis?.cancelledOrdersCount !== undefined
            ? toSafeNum(rawKpis.cancelledOrdersCount, 0)
            : undefined,
      },
      dailyRevenue,
      revenueSeries: dailyRevenue,
      branchComparison,
      categoryRevenue,
      categoryBreakdown: categoryRevenue,
      orderStatusBreakdown,
      paymentMethodBreakdown,
      trafficSeries,
      topProducts,
    };
  },

  getBranchOverview: async (days = 7, branchId?: string): Promise<BranchOverviewAnalytics> => {
    const { data } = await api.get<unknown>(API_ENDPOINTS.ANALYTICS.BRANCH_OVERVIEW, {
      params: {
        days,
        ...(branchId ? { branchId } : {}),
      },
    });
    const raw = unwrapPayload(data);
    const rawKpis = asRecord(raw.kpis);

    const dailyRevenue = mapRevenueSeries(
      asRecordArray(raw.revenueSeries ?? raw.dailyRevenue ?? raw.revenueByDay)
    );

    const storageBreakdown = asRecordArray(raw.storageBreakdown).map((rs) => ({
      storageType: (rs.storageType as StorageType) || 'FRESH',
      labelVi: String(rs.labelVi ?? rs.storageType ?? ''),
      labelEn: String(rs.labelEn ?? rs.storageType ?? ''),
      revenue: toSafeNum(rs.revenue, 0),
      units: toSafeNum(rs.units ?? rs.quantity, 0),
      percentage: toSafeNum(rs.percentage, 0),
    }));

    const topProducts = mapTopProducts(asRecordArray(raw.topProducts));
    const orderStatusBreakdown = mapOrderStatusBreakdown(
      asRecordArray(raw.orderStatusBreakdown)
    );
    const paymentMethodBreakdown = mapPaymentMethodBreakdown(
      asRecordArray(raw.paymentMethodBreakdown)
    );

    return {
      days: toSafeNum(raw.days, days),
      branchId: typeof raw.branchId === 'string' ? raw.branchId : branchId,
      branchName: typeof raw.branchName === 'string' ? raw.branchName : undefined,
      topProductsCriteria:
        typeof raw.topProductsCriteria === 'string' ? raw.topProductsCriteria : undefined,
      kpis: {
        todayRevenue: toSafeNum(rawKpis?.todayRevenue ?? raw.todayRevenue, 0),
        periodRevenue: toSafeNum(rawKpis?.periodRevenue ?? rawKpis?.totalRevenue, 0),
        pendingOrdersCount: toSafeNum(rawKpis?.pendingOrdersCount, 0),
        shippingOrdersCount: toSafeNum(rawKpis?.shippingOrdersCount, 0),
        completedOrdersCount: toSafeNum(rawKpis?.completedOrdersCount, 0),
        paidOrdersCount:
          rawKpis?.paidOrdersCount !== undefined
            ? toSafeNum(rawKpis.paidOrdersCount, 0)
            : undefined,
        cancelledOrdersCount:
          rawKpis?.cancelledOrdersCount !== undefined
            ? toSafeNum(rawKpis.cancelledOrdersCount, 0)
            : undefined,
        expiringBatchesCount: toSafeNum(rawKpis?.expiringBatchesCount, 0),
        expiredBatchesCount:
          rawKpis?.expiredBatchesCount !== undefined
            ? toSafeNum(rawKpis.expiredBatchesCount, 0)
            : undefined,
      },
      dailyRevenue,
      revenueSeries: dailyRevenue,
      orderStatusBreakdown,
      paymentMethodBreakdown,
      storageBreakdown,
      topProducts,
    };
  },
};

export const analyticsApi = analyticsService;
