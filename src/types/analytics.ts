import type { StorageType } from './product';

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

export interface AdminOverviewAnalytics {
  days: number;
  topProductsCriteria?: string;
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
}

export interface BranchOverviewAnalytics {
  days: number;
  branchId?: string;
  branchName?: string;
  topProductsCriteria?: string;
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
