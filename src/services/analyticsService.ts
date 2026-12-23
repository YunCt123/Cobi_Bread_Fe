import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { resolveOrderSource } from '@/utils/b2bPricing';
import type {
  AdminOverviewAnalytics,
  AnalyticsRevenueSource,
  BranchOverviewAnalytics,
  DashboardAlertBatchItem,
  DashboardInventoryAlerts,
  DashboardRecentOrderItem,
  OrderStatusBreakdownItem,
  PaymentMethodBreakdownItem,
  PeriodComparisonMetric,
  RevenueSeriesPoint,
  SourceBreakdownMetric,
  TopProductMetric,
} from '@/types/analytics';
import type { DeliveryType, OrderStatus, PaymentMethod, PaymentStatus } from '@/types/order';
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

function normalizeRevenueSource(val: unknown): AnalyticsRevenueSource {
  const s = String(val || '')
    .trim()
    .toLowerCase();
  if (s === 'retail' || s === 'pos' || s === 'b2b') return s;
  return 'all';
}

function mapSourceMetric(raw: RawRecord | null): SourceBreakdownMetric {
  return {
    revenue: toSafeNum(raw?.revenue, 0),
    paidRevenue: toSafeNum(raw?.paidRevenue ?? raw?.revenue, 0),
    orders: toSafeNum(raw?.orders, 0),
    completedOrders: toSafeNum(raw?.completedOrders, 0),
  };
}

function mapSourceBreakdown(
  raw: RawRecord | null
): Record<AnalyticsRevenueSource, SourceBreakdownMetric> | undefined {
  if (!raw) return undefined;
  return {
    all: mapSourceMetric(asRecord(raw.all)),
    retail: mapSourceMetric(asRecord(raw.retail)),
    pos: mapSourceMetric(asRecord(raw.pos)),
    b2b: mapSourceMetric(asRecord(raw.b2b)),
  };
}

function mapPeriodComparison(raw: RawRecord | null): PeriodComparisonMetric | undefined {
  if (!raw) return undefined;
  return {
    currentRevenue: toSafeNum(raw.currentRevenue, 0),
    previousRevenue: toSafeNum(raw.previousRevenue, 0),
    revenueGrowthPct: toSafeNum(raw.revenueGrowthPct, 0),
    currentOrders: toSafeNum(raw.currentOrders, 0),
    previousOrders: toSafeNum(raw.previousOrders, 0),
    ordersGrowthPct: toSafeNum(raw.ordersGrowthPct, 0),
  };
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
      retailRevenue:
        r.retailRevenue !== undefined ? toSafeNum(r.retailRevenue, 0) : undefined,
      posRevenue: r.posRevenue !== undefined ? toSafeNum(r.posRevenue, 0) : undefined,
      b2bRevenue: r.b2bRevenue !== undefined ? toSafeNum(r.b2bRevenue, 0) : undefined,
      retailOrders: r.retailOrders !== undefined ? toSafeNum(r.retailOrders, 0) : undefined,
      posOrders: r.posOrders !== undefined ? toSafeNum(r.posOrders, 0) : undefined,
      b2bOrders: r.b2bOrders !== undefined ? toSafeNum(r.b2bOrders, 0) : undefined,
    };
  });
}

function mapTopProducts(rawList: RawRecord[]): TopProductMetric[] {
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

function mapRecentOrders(rawList: RawRecord[]): DashboardRecentOrderItem[] {
  return rawList.map((r) => ({
    id: String(r.id ?? ''),
    orderCode: String(r.orderCode ?? ''),
    source: resolveOrderSource({
      source: typeof r.source === 'string' ? r.source : undefined,
      staffId: typeof r.staffId === 'string' ? r.staffId : undefined,
    }),
    status: (typeof r.status === 'string' ? r.status : 'PENDING') as OrderStatus,
    paymentMethod: (typeof r.paymentMethod === 'string'
      ? r.paymentMethod
      : 'COD') as PaymentMethod,
    paymentStatus: (typeof r.paymentStatus === 'string'
      ? r.paymentStatus
      : 'UNPAID') as PaymentStatus,
    deliveryType: (typeof r.deliveryType === 'string'
      ? r.deliveryType
      : 'EXPRESS_NOW') as DeliveryType,
    totalAmount: toSafeNum(r.totalAmount, 0),
    branchId: typeof r.branchId === 'string' ? r.branchId : null,
    branchName: typeof r.branchName === 'string' ? r.branchName : null,
    customerName: typeof r.customerName === 'string' ? r.customerName : null,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
  }));
}

function mapAlertBatchList(rawList: RawRecord[]): DashboardAlertBatchItem[] {
  return rawList.map((b) => {
    const prod = asRecord(b.product);
    const branch = asRecord(b.branch);
    return {
      id: String(b.id ?? ''),
      batchCode: String(b.batchCode ?? ''),
      quantity: toSafeNum(b.quantity, 0),
      expiresAt: typeof b.expiresAt === 'string' ? b.expiresAt : '',
      branchId:
        typeof b.branchId === 'string'
          ? b.branchId
          : typeof branch?.id === 'string'
          ? branch.id
          : null,
      branchName:
        typeof b.branchName === 'string'
          ? b.branchName
          : typeof branch?.name === 'string'
          ? branch.name
          : null,
      productId:
        typeof b.productId === 'string'
          ? b.productId
          : typeof prod?.id === 'string'
          ? prod.id
          : null,
      productName:
        typeof b.productName === 'string'
          ? b.productName
          : typeof prod?.name === 'string'
          ? prod.name
          : null,
      productNameEn:
        typeof b.productNameEn === 'string'
          ? b.productNameEn
          : typeof prod?.nameEn === 'string'
          ? prod.nameEn
          : null,
      sku:
        typeof b.sku === 'string'
          ? b.sku
          : typeof prod?.sku === 'string'
          ? prod.sku
          : null,
    };
  });
}

function mapInventoryAlerts(raw: RawRecord | null): DashboardInventoryAlerts | undefined {
  if (!raw) return undefined;
  return {
    expiringSoonBatches: mapAlertBatchList(asRecordArray(raw.expiringSoonBatches)),
    expiredBatches: mapAlertBatchList(asRecordArray(raw.expiredBatches)),
    lowStockProducts: asRecordArray(raw.lowStockProducts).map((p) => ({
      productId: String(p.productId ?? p.id ?? ''),
      sku: typeof p.sku === 'string' ? p.sku : undefined,
      name: String(p.name ?? p.productName ?? ''),
      nameEn: typeof p.nameEn === 'string' ? p.nameEn : null,
      availableQty: toSafeNum(p.availableQty ?? p.quantity, 0),
      branchId: typeof p.branchId === 'string' ? p.branchId : null,
      branchName: typeof p.branchName === 'string' ? p.branchName : null,
    })),
  };
}

export interface AdminOverviewQueryParams {
  days?: 7 | 30 | 90 | number;
  range?: '7d' | '30d' | '90d';
  branchId?: string;
  source?: AnalyticsRevenueSource;
}

export function computeSharePercentages(
  items: ReadonlyArray<{ revenue: number; percentage?: number | null }>
): number[] {
  if (items.length === 0) return [];

  const hasProvided = items.some((item) => Number(item.percentage ?? 0) > 0);
  if (hasProvided) {
    return items.map((item) => Math.max(0, Number(item.percentage ?? 0)));
  }

  const totalRevenue = items.reduce(
    (sum, item) => sum + (Number.isFinite(item.revenue) && item.revenue > 0 ? item.revenue : 0),
    0
  );
  if (totalRevenue <= 0) {
    return items.map(() => 0);
  }

  // Largest-remainder rounding to 1 decimal place so non-empty shares sum to 100.0%
  const rawTenths = items.map((item) => {
    const val = Number.isFinite(item.revenue) && item.revenue > 0 ? item.revenue : 0;
    return (val / totalRevenue) * 1000;
  });
  const floored = rawTenths.map((v) => Math.floor(v));
  let remainder = 1000 - floored.reduce((a, b) => a + b, 0);

  const order = rawTenths
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    if (rawTenths[order[i].idx] > 0) {
      floored[order[i].idx] += 1;
      remainder -= 1;
    }
  }

  return floored.map((v) => Number((v / 10).toFixed(1)));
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

  getAdminOverview: async (
    daysOrParams: number | AdminOverviewQueryParams = 30
  ): Promise<AdminOverviewAnalytics> => {
    const opts: AdminOverviewQueryParams =
      typeof daysOrParams === 'number' ? { days: daysOrParams } : daysOrParams;
    const days = opts.days ?? (opts.range ? Number(opts.range.replace('d', '')) : 30);
    const range = opts.range ?? (`${days}d` as '7d' | '30d' | '90d');
    const params: Record<string, string | number> = {
      range,
      days,
    };
    if (opts.source) {
      params.source = opts.source;
    }
    if (opts.branchId && opts.branchId !== 'all') {
      params.branchId = opts.branchId;
    } else if (opts.branchId === 'all') {
      params.branchId = 'all';
    }

    const { data } = await api.get<unknown>(API_ENDPOINTS.ANALYTICS.ADMIN_OVERVIEW, {
      params,
    });
    const raw = unwrapPayload(data);
    const rawCharts = asRecord(raw.charts);
    const rawKpis = asRecord(raw.kpis);
    const periodComparison = mapPeriodComparison(asRecord(raw.periodComparison));
    const sourceBreakdown = mapSourceBreakdown(asRecord(raw.sourceBreakdown));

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
      branchNameEn:
        typeof rb.branchNameEn === 'string'
          ? rb.branchNameEn
          : typeof rb.nameEn === 'string'
          ? rb.nameEn
          : null,
      city: typeof rb.city === 'string' ? rb.city : undefined,
      region: typeof rb.region === 'string' ? rb.region : null,
      revenue: toSafeNum(rb.revenue ?? rb.totalRevenue, 0),
      orders: toSafeNum(rb.orders ?? rb.ordersCount ?? rb.orderCount, 0),
    }));

    const rawCategoryItems = asRecordArray(
      raw.categoryBreakdown ?? raw.categoryRevenue
    ).map((rc) => ({
      categoryId: String(rc.categoryId ?? rc.id ?? rc.name ?? ''),
      name: String(rc.name ?? rc.categoryName ?? ''),
      nameEn: typeof rc.nameEn === 'string' ? rc.nameEn : null,
      revenue: toSafeNum(rc.revenue ?? rc.totalRevenue, 0),
      percentage: toSafeNum(rc.percentage ?? rc.share, 0),
    }));
    const categoryPercentages = computeSharePercentages(rawCategoryItems);
    const categoryRevenue = rawCategoryItems.map((item, idx) => ({
      ...item,
      percentage: categoryPercentages[idx] ?? 0,
    }));

    const topProducts = mapTopProducts(asRecordArray(raw.topProducts));
    const orderStatusBreakdown = mapOrderStatusBreakdown(
      asRecordArray(raw.orderStatusBreakdown)
    );
    const paymentMethodBreakdown = mapPaymentMethodBreakdown(
      asRecordArray(raw.paymentMethodBreakdown)
    );
    const recentOrders = Array.isArray(raw.recentOrders)
      ? mapRecentOrders(asRecordArray(raw.recentOrders))
      : undefined;
    const inventoryAlerts = mapInventoryAlerts(asRecord(raw.inventoryAlerts));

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
      range: typeof raw.range === 'string' ? raw.range : range,
      branchId: typeof raw.branchId === 'string' ? raw.branchId : opts.branchId || 'all',
      branchName: typeof raw.branchName === 'string' ? raw.branchName : null,
      branchNameEn: typeof raw.branchNameEn === 'string' ? raw.branchNameEn : null,
      sourceFilter: normalizeRevenueSource(raw.sourceFilter ?? opts.source),
      visitsScope: typeof raw.visitsScope === 'string' ? raw.visitsScope : undefined,
      revenueCriteria:
        typeof raw.revenueCriteria === 'string' ? raw.revenueCriteria : undefined,
      topProductsCriteria:
        typeof raw.topProductsCriteria === 'string' ? raw.topProductsCriteria : undefined,
      sourceBreakdown,
      periodComparison,
      kpis: {
        totalRevenue,
        revenueGrowth: toSafeNum(
          rawKpis?.revenueGrowth ?? periodComparison?.revenueGrowthPct,
          0
        ),
        totalOrders,
        ordersGrowth: toSafeNum(
          rawKpis?.ordersGrowth ?? periodComparison?.ordersGrowthPct,
          0
        ),
        aov,
        totalVisitors,
        totalVisits: totalVisitors,
        conversionRate,
        expiringBatchesCount: toSafeNum(
          rawKpis?.expiringBatchesCount ?? rawKpis?.expiringSoonBatchesCount,
          0
        ),
        expiredBatchesCount: toSafeNum(rawKpis?.expiredBatchesCount, 0),
        pendingOrdersCount:
          rawKpis?.pendingOrdersCount !== undefined
            ? toSafeNum(rawKpis.pendingOrdersCount, 0)
            : undefined,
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
      recentOrders,
      inventoryAlerts,
    };
  },

  getBranchOverview: async (
    days = 7,
    branchId?: string,
    source?: AnalyticsRevenueSource
  ): Promise<BranchOverviewAnalytics> => {
    const range = `${days}d`;
    const { data } = await api.get<unknown>(API_ENDPOINTS.ANALYTICS.BRANCH_OVERVIEW, {
      params: {
        range,
        days,
        ...(branchId ? { branchId } : {}),
        ...(source ? { source } : {}),
      },
    });
    const raw = unwrapPayload(data);
    const rawKpis = asRecord(raw.kpis);
    const sourceBreakdown = mapSourceBreakdown(asRecord(raw.sourceBreakdown));

    const dailyRevenue = mapRevenueSeries(
      asRecordArray(raw.revenueSeries ?? raw.dailyRevenue ?? raw.revenueByDay)
    );

    const storageLabelMap: Record<StorageType, { vi: string; en: string }> = {
      FRESH: { vi: 'Bánh tươi (0–10°C)', en: 'Fresh (0–10°C)' },
      FROZEN: { vi: 'Đông lạnh (-18°C)', en: 'Frozen (-18°C)' },
      AMBIENT: { vi: 'Nhiệt độ phòng', en: 'Ambient' },
    };

    const rawStorageItems = asRecordArray(
      raw.storageTypeBreakdown ?? raw.storageBreakdown
    ).map((rs) => {
      const storageType = (rs.storageType as StorageType) || 'FRESH';
      const fallbackLabels = storageLabelMap[storageType] ?? storageLabelMap.FRESH;
      return {
        storageType,
        labelVi:
          typeof rs.labelVi === 'string' && rs.labelVi ? rs.labelVi : fallbackLabels.vi,
        labelEn:
          typeof rs.labelEn === 'string' && rs.labelEn ? rs.labelEn : fallbackLabels.en,
        revenue: toSafeNum(rs.revenue, 0),
        units: toSafeNum(rs.quantitySold ?? rs.units ?? rs.quantity, 0),
        stockQuantity: toSafeNum(rs.stockQuantity, 0),
        percentage: toSafeNum(rs.percentage, 0),
      };
    });
    const storagePercentages = computeSharePercentages(rawStorageItems);
    const storageBreakdown = rawStorageItems.map((item, idx) => ({
      ...item,
      percentage: storagePercentages[idx] ?? 0,
    }));

    const topProducts = mapTopProducts(asRecordArray(raw.topProducts));
    const orderStatusBreakdown = mapOrderStatusBreakdown(
      asRecordArray(raw.orderStatusBreakdown)
    );
    const paymentMethodBreakdown = mapPaymentMethodBreakdown(
      asRecordArray(raw.paymentMethodBreakdown)
    );
    const recentOrders = Array.isArray(raw.recentOrders)
      ? mapRecentOrders(asRecordArray(raw.recentOrders))
      : undefined;

    return {
      days: toSafeNum(raw.days, days),
      branchId: typeof raw.branchId === 'string' ? raw.branchId : branchId,
      branchName: typeof raw.branchName === 'string' ? raw.branchName : undefined,
      sourceFilter: normalizeRevenueSource(raw.sourceFilter ?? source),
      revenueCriteria:
        typeof raw.revenueCriteria === 'string' ? raw.revenueCriteria : undefined,
      topProductsCriteria:
        typeof raw.topProductsCriteria === 'string' ? raw.topProductsCriteria : undefined,
      sourceBreakdown,
      kpis: {
        todayRevenue: toSafeNum(rawKpis?.todayRevenue ?? raw.todayRevenue, 0),
        todayOrders: toSafeNum(rawKpis?.todayOrders ?? raw.todayOrders, 0),
        periodRevenue: toSafeNum(rawKpis?.periodRevenue ?? rawKpis?.totalRevenue, 0),
        totalOrders: toSafeNum(rawKpis?.totalOrders ?? raw.totalOrders, 0),
        pendingOrdersCount: toSafeNum(rawKpis?.pendingOrdersCount, 0),
        shippingOrdersCount: toSafeNum(rawKpis?.shippingOrdersCount, 0),
        completedOrdersCount: toSafeNum(
          rawKpis?.completedOrdersCount ?? rawKpis?.completedOrders,
          0
        ),
        paidOrdersCount:
          rawKpis?.paidOrdersCount !== undefined
            ? toSafeNum(rawKpis.paidOrdersCount, 0)
            : undefined,
        cancelledOrdersCount:
          rawKpis?.cancelledOrdersCount !== undefined
            ? toSafeNum(rawKpis.cancelledOrdersCount, 0)
            : undefined,
        expiringBatchesCount: toSafeNum(
          rawKpis?.expiringBatchesCount ?? rawKpis?.expiringSoonBatchesCount,
          0
        ),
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
      recentOrders,
    };
  },
};

export const analyticsApi = analyticsService;
