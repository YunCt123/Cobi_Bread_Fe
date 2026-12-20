import type { DeliveryType, OrderSource, OrderStatus, PaymentMethod, PaymentStatus } from './order';
import type { StorageType } from './product';

export type AnalyticsRevenueSource = 'all' | 'retail' | 'pos' | 'b2b';

export interface SourceBreakdownMetric {
  revenue: number;
  paidRevenue: number;
  orders: number;
  completedOrders: number;
}

export interface PeriodComparisonMetric {
  currentRevenue: number;
  previousRevenue: number;
  revenueGrowthPct: number;
  currentOrders: number;
  previousOrders: number;
  ordersGrowthPct: number;
}

export interface OrderStatusBreakdownItem {
  status: string;
  count: number;
  revenue?: number;
}

export interface PaymentMethodBreakdownItem {
  method: string;
  count: number;
  revenue?: number;
}

export interface RevenueSeriesPoint {
  date: string;
  label: string;
  revenue: number;
  paidRevenue?: number;
  orders: number;
  completedOrders?: number;
  retailRevenue?: number;
  posRevenue?: number;
  b2bRevenue?: number;
  retailOrders?: number;
  posOrders?: number;
  b2bOrders?: number;
}

export interface TopProductMetric {
  productId: string;
  sku: string;
  name: string;
  nameEn?: string | null;
  storageType: StorageType;
  unitsSold: number;
  quantitySold?: number;
  revenue: number;
  image?: string;
}

export interface DashboardRecentOrderItem {
  id: string;
  orderCode: string;
  source: OrderSource;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  deliveryType: DeliveryType;
  totalAmount: number;
  branchId?: string | null;
  branchName?: string | null;
  customerName?: string | null;
  createdAt: string;
}

export interface DashboardAlertBatchItem {
  id: string;
  batchCode: string;
  quantity: number;
  expiresAt: string;
  branchId?: string | null;
  branchName?: string | null;
  productId?: string | null;
  productName?: string | null;
  productNameEn?: string | null;
  sku?: string | null;
}

export interface DashboardLowStockProductItem {
  productId: string;
  sku?: string;
  name: string;
  nameEn?: string | null;
  availableQty: number;
  branchId?: string | null;
  branchName?: string | null;
}

export interface DashboardInventoryAlerts {
  expiringSoonBatches: DashboardAlertBatchItem[];
  expiredBatches: DashboardAlertBatchItem[];
  lowStockProducts?: DashboardLowStockProductItem[];
}

export interface AdminOverviewAnalytics {
  days: number;
  range?: string;
  branchId?: string;
  branchName?: string | null;
  branchNameEn?: string | null;
  sourceFilter?: AnalyticsRevenueSource;
  visitsScope?: string;
  revenueCriteria?: string;
  topProductsCriteria?: string;
  sourceBreakdown?: Record<AnalyticsRevenueSource, SourceBreakdownMetric>;
  periodComparison?: PeriodComparisonMetric;
  kpis: {
    totalRevenue: number;
    revenueGrowth: number;
    totalOrders: number;
    ordersGrowth: number;
    aov: number;
    totalVisitors: number;
    totalVisits?: number;
    conversionRate: number;
    expiringBatchesCount: number;
    expiredBatchesCount: number;
    pendingOrdersCount?: number;
    completedOrdersCount?: number;
    paidOrdersCount?: number;
    cancelledOrdersCount?: number;
  };
  dailyRevenue: RevenueSeriesPoint[];
  revenueSeries?: RevenueSeriesPoint[];
  branchComparison: Array<{
    branchId: string;
    branchName: string;
    branchNameEn?: string | null;
    city?: string;
    region?: string | null;
    revenue: number;
    orders: number;
  }>;
  categoryRevenue: Array<{
    categoryId: string;
    name: string;
    nameEn?: string | null;
    revenue: number;
    percentage: number;
  }>;
  categoryBreakdown?: Array<{
    categoryId: string;
    name: string;
    nameEn?: string | null;
    revenue: number;
    percentage: number;
  }>;
  orderStatusBreakdown?: OrderStatusBreakdownItem[];
  paymentMethodBreakdown?: PaymentMethodBreakdownItem[];
  trafficSeries: Array<{
    date: string;
    label: string;
    visitors: number;
    visits?: number;
    orders: number;
  }>;
  topProducts: TopProductMetric[];
  recentOrders?: DashboardRecentOrderItem[];
  inventoryAlerts?: DashboardInventoryAlerts;
}

export interface BranchOverviewAnalytics {
  days: number;
  branchId?: string;
  branchName?: string;
  sourceFilter?: AnalyticsRevenueSource;
  revenueCriteria?: string;
  topProductsCriteria?: string;
  sourceBreakdown?: Record<AnalyticsRevenueSource, SourceBreakdownMetric>;
  kpis: {
    todayRevenue: number;
    periodRevenue: number;
    pendingOrdersCount: number;
    shippingOrdersCount: number;
    completedOrdersCount: number;
    paidOrdersCount?: number;
    cancelledOrdersCount?: number;
    expiringBatchesCount: number;
    expiredBatchesCount?: number;
  };
  dailyRevenue: RevenueSeriesPoint[];
  revenueSeries?: RevenueSeriesPoint[];
  orderStatusBreakdown?: OrderStatusBreakdownItem[];
  paymentMethodBreakdown?: PaymentMethodBreakdownItem[];
  storageBreakdown: Array<{
    storageType: StorageType;
    labelVi: string;
    labelEn: string;
    revenue: number;
    units: number;
    percentage: number;
  }>;
  topProducts: TopProductMetric[];
}

export type AdminOverviewStats = AdminOverviewAnalytics;
export type BranchOverviewStats = BranchOverviewAnalytics;
