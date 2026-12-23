'use client';

import { formatNumber, formatCurrencyVND } from '@/utils/format';
import { useMounted } from '@/hooks/useMounted';
import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
const AdminRevenueAreaChart = dynamic(
  () =>
    import('@/components/admin/AdminDashboardCharts').then(
      (m) => m.AdminRevenueAreaChart
    ),
  { ssr: false, loading: () => <div className="h-full rounded-xl bg-stone-100 animate-pulse" /> }
);
const ManagerStorageDonutChart = dynamic(
  () =>
    import('@/components/manager/ManagerDashboardCharts').then(
      (m) => m.ManagerStorageDonutChart
    ),
  { ssr: false, loading: () => <div className="h-full rounded-xl bg-stone-100 animate-pulse" /> }
);
import {
  Store,
  DollarSign,
  ClipboardList,
  Truck,
  AlertTriangle,
  RefreshCw,
  ArrowUpRight,
  FileSpreadsheet,
  Boxes,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  FilterPills,
  PortalPageHeader,
  RankBadge,
  StatusBadge,
} from '@/components/common';
import { useAuthStore } from '@/stores/auth.store';
import { branchesApi, authApi, analyticsApi } from '@/services';
import type { AnalyticsRevenueSource, Branch } from '@/types';
import {
  buildPortalInventoryFilterLink,
  buildPortalOrderLink,
  buildPortalOrdersFilterLink,
} from '@/utils/portalDeepLinks';
import { getStorageBadge } from '@/components/storefront/ProductCard';
import {
  useTranslation,
  getLocalizedBranchName,
  getLocalizedBranchAddress,
} from '@/i18n';
import {
  ChartEmptyState,
  DASHBOARD_CHART_COLORS,
  DashboardChartTooltip,
  REVENUE_CHANNEL_COLORS,
  STORAGE_DONUT_COLORS,
  formatCompactVndAxis,
} from '@/components/admin/DashboardChartPrimitives';

const STORAGE_COLORS = ['#0F766E', '#0284C7', '#D97706'];

export function ManagerDashboardView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isHydrated, updateUser } = useAuthStore();
  const { t, locale } = useTranslation();

  const [days, setDays] = useState<7 | 30>(7);
  const [source, setSource] = useState<AnalyticsRevenueSource>('all');
  const [branchDetails, setBranchDetails] = useState<Branch | null>(null);
  const mounted = useMounted();

  useRealtimeEvent(
    [
      REALTIME_EVENTS.ORDER_CREATED,
      REALTIME_EVENTS.ORDER_UPDATED,
      REALTIME_EVENTS.INVENTORY_UPDATED,
    ],
    (_payload, eventName) => {
      queryClient.invalidateQueries({ queryKey: ['branch-overview-analytics'] });
      if (eventName === REALTIME_EVENTS.ORDER_CREATED) {
        toast.info(t.realtime.newOrderToast);
      }
    },
    { enabled: Boolean(isHydrated && user && user.role !== 'CUSTOMER') }
  );

  useEffect(() => {
    async function syncMeAndBranch() {
      if (!isHydrated) return;
      if (!user) {
        router.push('/login?redirect=/manager');
        return;
      }
      if (user.role === 'CUSTOMER') {
        router.push('/');
        return;
      }

      try {
        const me = await authApi.getMe();
        updateUser(me);
        if (me.branchId) {
          const b = await branchesApi.getBranchById(me.branchId, locale);
          setBranchDetails(b);
        }
      } catch {
        // Fallback to cached user.branch if offline
      }
    }
    syncMeAndBranch();
  }, [isHydrated, user, locale, router, updateUser]);

  const activeBranchId = branchDetails?.id || user?.branchId || undefined;

  const {
    data: analytics,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['branch-overview-analytics', days, activeBranchId, source],
    queryFn: () => analyticsApi.getBranchOverview(days, activeBranchId, source),
    enabled: Boolean(isHydrated && user && user.role !== 'CUSTOMER'),
    placeholderData: (prev) => prev,
  });

  if (!isHydrated || !user || user.role === 'CUSTOMER') {
    return (
      <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-3 border-[#F37021] border-t-transparent animate-spin" />
      </div>
    );
  }

  const kpis = analytics?.kpis;
  const sourceBreakdown = analytics?.sourceBreakdown;
  const dailyRevenueSeries = analytics?.dailyRevenue ?? analytics?.revenueSeries ?? [];
  const hasChannelSeries =
    source === 'all' &&
    dailyRevenueSeries.some(
      (d) =>
        d.retailRevenue !== undefined ||
        d.posRevenue !== undefined ||
        d.b2bRevenue !== undefined
    );
  const sourceFilterOptions: Array<{
    id: AnalyticsRevenueSource;
    label: string;
    dotColor: string;
  }> = [
    {
      id: 'all',
      label: t.b2bRevenue.sourceAll,
      dotColor: REVENUE_CHANNEL_COLORS.all,
    },
    {
      id: 'retail',
      label: t.b2bRevenue.sourceRetail,
      dotColor: REVENUE_CHANNEL_COLORS.retail,
    },
    {
      id: 'pos',
      label: t.b2bRevenue.sourcePos,
      dotColor: REVENUE_CHANNEL_COLORS.pos,
    },
    {
      id: 'b2b',
      label: t.b2bRevenue.sourceB2b,
      dotColor: REVENUE_CHANNEL_COLORS.b2b,
    },
  ];
  const activeSourceLabel =
    sourceFilterOptions.find((opt) => opt.id === source)?.label ?? t.b2bRevenue.sourceAll;
  const storageBreakdownSeries = analytics?.storageBreakdown ?? [];
  const orderStatusBreakdown = analytics?.orderStatusBreakdown ?? [];
  const paymentMethodBreakdown = analytics?.paymentMethodBreakdown ?? [];
  const recentOrders = analytics?.recentOrders ?? [];
  const topProductsList = analytics?.topProducts ?? [];
  const periodLabel =
    dailyRevenueSeries.length > 0
      ? `${dailyRevenueSeries[0].label} – ${dailyRevenueSeries[dailyRevenueSeries.length - 1].label}`
      : `${days} ${locale === 'en' ? 'days' : 'ngày'}`;
  const branchName = branchDetails
    ? getLocalizedBranchName(branchDetails, locale)
    : user.branch
    ? getLocalizedBranchName(user.branch, locale)
    : 'Cobi Bread Branch';

  const handleRefresh = async () => {
    const res = await refetch();
    if (res.isError) {
      toast.error(
        locale === 'en'
          ? 'Unable to refresh branch analytics'
          : 'Không thể làm mới số liệu chi nhánh'
      );
    } else {
      toast.success(
        locale === 'en' ? 'Branch dashboard refreshed' : 'Đã cập nhật số liệu chi nhánh'
      );
    }
  };

  return (
    <PortalShell roleMode="MANAGER">
      <div className="space-y-6">
        <PortalPageHeader
          badge="BRANCH OPERATIONS CONSOLE"
          badgeExtra={
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-xs font-semibold text-stone-700">
              {branchName}
            </span>
          }
          title={
            locale === 'en'
              ? `Branch Dashboard — ${user.fullName}`
              : `Bảng Điều Khiển Chi Nhánh — ${user.fullName}`
          }
          description={
            branchDetails || user.branch
              ? `${
                  branchDetails
                    ? getLocalizedBranchAddress(branchDetails, locale)
                    : user.branch?.address || ''
                }${
                  branchDetails?.openHours || user.branch?.openHours
                    ? ` • ${branchDetails?.openHours || user.branch?.openHours}`
                    : ''
                }${
                  branchDetails?.phone || user.branch?.phone
                    ? ` • ${branchDetails?.phone || user.branch?.phone}`
                    : ''
                }`
              : undefined
          }
          rightSlot={
            <>
              <div className="inline-flex items-center bg-[#F8F7F4] p-1 rounded-xl border border-black/5">
                {([7, 30] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDays(d)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      days === d
                        ? 'bg-[#231812] text-white shadow-2xs'
                        : 'text-stone-600 hover:text-[#231812]'
                    }`}
                  >
                    {d} {locale === 'en' ? 'Days' : 'ngày'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={isFetching}
                className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white hover:bg-stone-50 border border-black/10 text-xs font-bold text-[#231812] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-[#F37021]' : ''}`} />
                <span>{locale === 'en' ? 'Refresh' : 'Làm mới'}</span>
              </button>
            </>
          }
        />

        {/* Error State Banner */}
        {isError && !isLoading && (
          <div className="rounded-2xl border border-red-200 bg-red-50/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-red-900">
                  {locale === 'en'
                    ? 'Unable to load branch analytics'
                    : 'Không thể tải dữ liệu thống kê chi nhánh'}
                </h3>
                <p className="text-xs text-red-700 mt-0.5">
                  {locale === 'en'
                    ? 'Please check your network or click Retry to reload branch metrics.'
                    : 'Vui lòng kiểm tra kết nối hoặc bấm Thử lại để nạp dữ liệu chi nhánh.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{locale === 'en' ? 'Retry' : 'Thử lại'}</span>
            </button>
          </div>
        )}

        {/* 4 KPI Cards */}
        {isLoading || !kpis ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-32 rounded-2xl bg-white border border-black/5 p-5 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Today's Revenue */}
            <div className="bg-white rounded-2xl p-5 border border-black/5 shadow-2xs flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-500">
                  {locale === 'en' ? "Today's Revenue" : 'Doanh thu hôm nay'}
                </span>
                <div className="w-8 h-8 rounded-xl bg-orange-50 text-[#F37021] flex items-center justify-center">
                  <DollarSign className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-xl font-bold text-[#231812] tabular-nums">
                  {formatCurrencyVND(kpis?.todayRevenue)}
                </p>
                <span className="text-[11px] font-medium text-stone-500 mt-1 block tabular-nums">
                  {locale === 'en'
                    ? `${formatNumber(kpis?.todayOrders ?? 0)} orders today · ${days}d: ${formatCurrencyVND(kpis?.periodRevenue)} (${formatNumber(kpis?.totalOrders ?? 0)} orders)`
                    : `${formatNumber(kpis?.todayOrders ?? 0)} đơn hôm nay · ${days} ngày: ${formatCurrencyVND(kpis?.periodRevenue)} (${formatNumber(kpis?.totalOrders ?? 0)} đơn)`}
                </span>
                {Number(kpis?.cancelledOrdersCount ?? 0) > 0 && (
                  <span className="mt-1 inline-flex items-center px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-[10px] font-medium text-red-700 tabular-nums">
                    {formatNumber(kpis?.cancelledOrdersCount)}{' '}
                    {locale === 'en' ? 'cancelled orders' : 'đơn đã hủy'}
                  </span>
                )}
              </div>
            </div>

            {/* 2. Pending Orders */}
            <Link
              href={buildPortalOrdersFilterLink('MANAGER', { tab: 'PENDING_GROUP' })}
              className="group bg-white hover:bg-orange-50/30 rounded-2xl p-5 border border-black/5 hover:border-[#F37021]/40 shadow-2xs flex flex-col justify-between gap-3 transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-500">
                  {locale === 'en' ? 'Pending Approval' : 'Đơn chờ xác nhận'}
                </span>
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <ClipboardList className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-xl font-bold text-[#F37021] tabular-nums">
                  {formatNumber(kpis?.pendingOrdersCount)}{' '}
                  <span className="text-xs font-semibold">
                    {locale === 'en' ? 'orders' : 'đơn'}
                  </span>
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#231812] group-hover:text-[#F37021] mt-1">
                  <span>{locale === 'en' ? 'Approve now' : 'Xử lý duyệt đơn'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>

            {/* 3. Preparing / Shipping Orders */}
            <Link
              href={buildPortalOrdersFilterLink('MANAGER', { tab: 'SHIPPING_GROUP' })}
              className="group bg-white hover:bg-blue-50/30 rounded-2xl p-5 border border-black/5 shadow-2xs flex flex-col justify-between gap-3 transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-500">
                  {locale === 'en' ? 'Preparing & Shipping' : 'Đơn đang làm / giao'}
                </span>
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Truck className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-xl font-bold text-[#231812] tabular-nums">
                  {formatNumber(kpis?.shippingOrdersCount)}{' '}
                  <span className="text-xs font-semibold text-stone-500">
                    {locale === 'en' ? 'active' : 'đơn đang chạy'}
                  </span>
                </p>
                <span className="text-[11px] font-medium text-emerald-700 mt-1 block">
                  {locale === 'en'
                    ? `${formatNumber(kpis?.completedOrdersCount)} delivered`
                    : `${formatNumber(kpis?.completedOrdersCount)} đơn đã hoàn tất`}
                </span>
              </div>
            </Link>

            {/* 4. Expiring FEFO Batches (<= 48h) */}
            <Link
              href={buildPortalInventoryFilterLink('MANAGER', {
                tab: Number(kpis?.expiredBatchesCount ?? 0) > 0 ? 'EXPIRED' : 'NEAR_EXPIRY',
              })}
              className="group bg-white hover:bg-red-50/30 rounded-2xl p-5 border border-black/5 hover:border-red-200 shadow-2xs flex flex-col justify-between gap-3 transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-500">
                  {locale === 'en' ? 'Near-Expiry (≤ 48h)' : 'Lô cận date (≤ 48h)'}
                </span>
                <div className="w-8 h-8 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-xl font-bold text-red-600 tabular-nums">
                  {formatNumber(kpis?.expiringBatchesCount)}{' '}
                  <span className="text-xs font-semibold">
                    {locale === 'en' ? 'near-expiry' : 'lô cận date'}
                  </span>
                </p>
                {Number(kpis?.expiredBatchesCount ?? 0) > 0 ? (
                  <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-200 text-[10px] font-semibold tabular-nums">
                    {formatNumber(kpis?.expiredBatchesCount)}{' '}
                    {locale === 'en' ? 'expired awaiting disposal' : 'lô hết hạn chờ hủy'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F37021] group-hover:underline mt-1">
                    <span>{locale === 'en' ? 'Check FEFO table' : 'Kiểm tra kho FEFO'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
            </Link>
          </div>
        )}

        {/* Charts Row: Area Chart (Branch Daily Revenue) + Donut Chart (Fresh vs Frozen Mix) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Area Chart with Channel Filter */}
          <div className="lg:col-span-7 bg-white rounded-2xl p-5 sm:p-6 border border-black/5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold text-[#231812]">
                    {locale === 'en'
                      ? `Branch Revenue Trend (${days} Days)`
                      : `Doanh Thu Chi Nhánh Theo Ngày (${days} ngày)`}
                  </h2>
                  {isFetching && !isLoading && (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-orange-600" aria-hidden="true" />
                  )}
                </div>
                <p className="text-xs text-stone-500 tabular-nums">
                  {periodLabel} •{' '}
                  <strong className="text-[var(--foreground)]">
                    {formatCurrencyVND(kpis?.periodRevenue ?? 0)}
                  </strong>
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <FilterPills
                  ariaLabel={t.b2bRevenue.sourceFilterLabel}
                  value={source}
                  onChange={setSource}
                  items={sourceFilterOptions.map((opt) => ({
                    id: opt.id,
                    label: opt.label,
                    count: sourceBreakdown?.[opt.id]?.orders,
                  }))}
                />
                <Link
                  href="/manager/reports"
                  className="inline-flex items-center gap-1 text-xs font-bold text-orange-700 hover:underline whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{locale === 'en' ? 'Export CSV' : 'Xuất CSV'}</span>
                </Link>
              </div>
            </div>

            {sourceBreakdown && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {sourceFilterOptions.map((opt) => {
                  const metric = sourceBreakdown[opt.id];
                  const isActive = source === opt.id;
                  return (
                    <button
                      key={`mgr-src-${opt.id}`}
                      type="button"
                      onClick={() => setSource(opt.id)}
                      style={
                        isActive
                          ? {
                              borderColor: opt.dotColor,
                              boxShadow: `0 0 0 1px ${opt.dotColor}26`,
                            }
                          : undefined
                      }
                      className={`text-left rounded-xl px-3 py-2 border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-white'
                          : 'bg-stone-50 border-stone-200/80 hover:border-stone-300'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-stone-600">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: opt.dotColor }}
                        />
                        <span className="truncate">{opt.label}</span>
                      </span>
                      <span
                        className="block text-xs sm:text-sm font-semibold tabular-nums mt-0.5 truncate"
                        style={{ color: isActive ? opt.dotColor : 'var(--foreground)' }}
                      >
                        {formatCurrencyVND(metric?.revenue ?? 0)}
                      </span>
                      <span className="block text-[10px] text-stone-600 tabular-nums">
                        {formatNumber(metric?.orders ?? 0)} {locale === 'en' ? 'orders' : 'đơn'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className={`h-72 w-full transition-opacity ${isFetching && !isLoading ? 'opacity-65' : ''}`}>
              {!mounted || isLoading ? (
                <div className="h-full rounded-xl bg-stone-100 animate-pulse" />
              ) : dailyRevenueSeries.length === 0 || (kpis?.periodRevenue ?? 0) === 0 ? (
                <ChartEmptyState
                  message={
                    locale === 'en'
                      ? `No ${activeSourceLabel} sales recorded in this period yet.`
                      : `Chưa có doanh thu (${activeSourceLabel}) của chi nhánh trong kỳ này.`
                  }
                />
              ) : (
                <AdminRevenueAreaChart
                  data={dailyRevenueSeries}
                  hasChannelSeries={hasChannelSeries}
                  source={source}
                  activeSourceLabel={activeSourceLabel}
                  locale={locale}
                  sourceLabels={{
                    retail: t.b2bRevenue.sourceRetail,
                    pos: t.b2bRevenue.sourcePos,
                    b2b: t.b2bRevenue.sourceB2b,
                  }}
                />
              )}
            </div>

            {orderStatusBreakdown.length > 0 && (
              <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-medium text-stone-600">
                  {locale === 'en' ? 'Order Status:' : 'Trạng thái đơn:'}
                </span>
                {orderStatusBreakdown.map((st) => (
                  <Link
                    key={st.status}
                    href={buildPortalOrdersFilterLink('MANAGER', {
                      status: st.status,
                      source: source === 'all' ? undefined : source,
                    })}
                    className="rounded-full transition-opacity hover:opacity-85"
                  >
                    <StatusBadge
                      variant="order"
                      value={st.status}
                      className="text-[11px] tabular-nums"
                      label={`${
                        t.ordersPage.statuses[
                          st.status as keyof typeof t.ordersPage.statuses
                        ] ?? st.status
                      }: ${formatNumber(st.count)}`}
                    />
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Donut Chart: Fresh 0-10°C vs Frozen -18°C vs Ambient */}
          <div className="lg:col-span-5 bg-white rounded-2xl p-5 sm:p-6 border border-black/5 shadow-2xs space-y-4">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#231812]">
                {locale === 'en'
                  ? 'Fresh (0-10°C) vs Frozen (-18°C) Mix'
                  : 'Tỷ Trọng Bánh Tươi (0-10°C) vs Đông Lạnh (-18°C)'}
              </h2>
              <p className="text-xs text-stone-500">
                {locale === 'en'
                  ? 'Revenue distribution by storage temperature condition'
                  : 'Phân bổ doanh thu theo điều kiện nhiệt độ bảo quản'}
              </p>
            </div>

            {!mounted || isLoading ? (
              <div className="h-72 rounded-xl bg-stone-100 animate-pulse" />
            ) : storageBreakdownSeries.every((s) => Number(s.revenue || 0) === 0) ? (
              <div className="h-72">
                <ChartEmptyState
                  message={
                    locale === 'en'
                      ? 'No storage revenue split recorded yet.'
                      : 'Chưa có doanh thu phân bổ theo nhiệt độ bảo quản.'
                  }
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-6 h-56 w-full">
                  <ManagerStorageDonutChart data={storageBreakdownSeries} locale={locale} />
                </div>

                <div className="sm:col-span-6 space-y-3">
                  {storageBreakdownSeries.map((entry, idx) => (
                    <div
                      key={entry.storageType}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0 font-semibold text-[#231812]">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              STORAGE_DONUT_COLORS[entry.storageType] ||
                              STORAGE_COLORS[idx % STORAGE_COLORS.length],
                          }}
                        />
                        <span className="truncate">
                          {locale === 'en' ? entry.labelEn : entry.labelVi}
                        </span>
                      </span>
                      <div className="text-right shrink-0">
                        <span className="font-semibold text-[#231812] tabular-nums">
                          {entry.percentage}%
                        </span>
                        <span className="block text-[10px] text-stone-500 tabular-nums">
                          {formatCompactVndAxis(entry.revenue)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Payment Method Breakdown + Recent Orders (scoped strictly to branch) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white rounded-2xl p-5 sm:p-6 border border-black/5 shadow-2xs space-y-3">
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-[var(--foreground)]">
                {locale === 'en' ? 'Payment Methods' : 'Phương Thức Thanh Toán'}
              </h2>
              <p className="text-xs text-stone-600">{periodLabel}</p>
            </div>
            {paymentMethodBreakdown.length === 0 ? (
              <p className="py-6 text-center text-xs text-stone-600">
                {locale === 'en' ? 'No payment data in this period.' : 'Chưa có dữ liệu thanh toán trong kỳ.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {paymentMethodBreakdown.map((pm) => (
                  <div
                    key={pm.method}
                    className="rounded-xl border border-stone-200/80 bg-stone-50 px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[var(--foreground)]">
                        {pm.method === 'BANK_TRANSFER'
                          ? locale === 'en'
                            ? 'Bank transfer'
                            : 'Chuyển khoản'
                          : pm.method}
                      </p>
                      <p className="text-[11px] text-stone-600 tabular-nums">
                        {formatNumber(pm.count)} {locale === 'en' ? 'orders' : 'đơn'}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-orange-700 tabular-nums">
                      {formatCurrencyVND(pm.revenue ?? 0)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 bg-white rounded-2xl border border-black/5 shadow-2xs overflow-hidden">
            <div className="p-5 border-b border-stone-100 flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-semibold text-[var(--foreground)]">
                {t.branchDashboard.recentOrdersTitle}
              </h2>
              <Link
                href={buildPortalOrdersFilterLink('MANAGER', {
                  source: source === 'all' ? undefined : source,
                })}
                className="text-xs font-semibold text-orange-700 hover:underline shrink-0"
              >
                {t.branchDashboard.viewAllOrders}
              </Link>
            </div>
            {recentOrders.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-600">
                {t.branchDashboard.recentOrdersEmpty}
              </div>
            ) : (
              <ul className="divide-y divide-stone-100">
                {recentOrders.map((o) => (
                  <li key={o.id}>
                    <Link
                      href={buildPortalOrderLink('MANAGER', o.orderCode || o.id)}
                      className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-orange-50/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-orange-700 truncate">
                          {o.orderCode}
                        </p>
                        <p className="text-[11px] text-stone-600 truncate">
                          {o.customerName || '—'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <StatusBadge
                          variant="source"
                          value={o.source}
                          className="px-2 py-0.5 text-[10px]"
                          label={
                            o.source === 'B2B'
                              ? t.b2bRevenue.sourceB2b
                              : o.source === 'POS'
                              ? t.b2bRevenue.sourcePos
                              : t.b2bRevenue.sourceRetail
                          }
                        />
                        <StatusBadge
                          variant="order"
                          value={o.status}
                          className="px-2 py-0.5 text-[10px]"
                          label={t.ordersPage.statuses[o.status] ?? o.status}
                        />
                        <span className="text-xs font-semibold text-[var(--foreground)] tabular-nums">
                          {formatCurrencyVND(o.totalAmount)}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Bottom: Top 5 Products Sold at This Branch (FE-4 synced with BE-4) + Quick Shortcuts */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white rounded-2xl border border-black/5 shadow-2xs overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-stone-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#231812]">
                  {locale === 'en'
                    ? 'Top 5 Best-Selling Products at Branch'
                    : 'Top 5 Sản Phẩm Bán Chạy Tại Chi Nhánh'}
                </h2>
                <p className="text-xs text-stone-500">
                  {locale === 'en'
                    ? 'Delivered & Paid orders (excluding cancelled) • Ranked by quantity sold'
                    : 'Đơn đã giao hoặc đã thanh toán (loại trừ đơn hủy) • Xếp hạng theo số lượng bán'}
                </p>
              </div>
            </div>

            {topProductsList.length === 0 ? (
              <div className="p-10 text-center text-xs text-stone-500">
                {locale === 'en'
                  ? 'No delivered or paid product sales at this branch in the selected period.'
                  : 'Chưa có sản phẩm bán ra từ đơn đã giao / đã thanh toán tại chi nhánh trong kỳ này.'}
              </div>
            ) : (
              <div className="portal-thin-scroll overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#F8F7F4] text-[11px] uppercase tracking-wider text-stone-500 font-semibold border-b border-stone-200/70">
                    <tr>
                      <th className="px-3.5 py-3 w-12 text-center">#</th>
                      <th className="px-3.5 py-3">
                        {locale === 'en' ? 'Product' : 'Sản Phẩm'}
                      </th>
                      <th className="px-3.5 py-3">
                        {locale === 'en' ? 'Storage' : 'Bảo Quản'}
                      </th>
                      <th className="px-3.5 py-3 text-right">
                        {locale === 'en' ? 'Qty Sold' : 'SL Bán'}
                      </th>
                      <th className="px-4 py-3 text-right">
                        {locale === 'en' ? 'Revenue' : 'Doanh Thu'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {topProductsList.map((prod, idx) => {
                      const badge = getStorageBadge(prod.storageType, locale);
                      const soldQty = Number(prod.quantitySold ?? prod.unitsSold ?? 0);
                      return (
                        <tr key={prod.productId || idx} className="hover:bg-stone-50/70">
                          <td className="px-3.5 py-3 text-center">
                            <RankBadge rank={idx + 1} />
                          </td>
                          <td className="px-3.5 py-3">
                            <p className="font-semibold text-[#231812]">
                              {locale === 'en' && prod.nameEn ? prod.nameEn : prod.name}
                            </p>
                            <span className="text-[11px] font-mono text-stone-400">
                              {prod.sku}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${badge.className}`}
                            >
                              {badge.shortLabel}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-right font-semibold tabular-nums text-[#231812]">
                            {formatNumber(soldQty)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-[#C2410C] tabular-nums whitespace-nowrap">
                            {formatCurrencyVND(prod?.revenue)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Quick Branch Operations Cards */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white rounded-2xl p-5 border border-black/5 shadow-2xs space-y-3">
              <h3 className="text-sm font-bold text-[#231812]">
                {locale === 'en' ? 'Branch Daily Workflow' : 'Tác Vụ Ca Trực Chi Nhánh'}
              </h3>

              <Link
                href="/manager/orders"
                className="p-3.5 rounded-xl bg-[#F8F7F4] hover:bg-orange-50/70 border border-black/5 flex items-center justify-between transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#F37021] flex items-center justify-center">
                    <ClipboardList className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#231812]">
                      {locale === 'en' ? 'Process Branch Orders' : 'Duyệt & In Phiếu Đơn Hàng'}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {locale === 'en'
                        ? '1-click transitions & packing slip'
                        : 'Chuyển trạng thái 1-click & in phiếu'}
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-stone-400" />
              </Link>

              <Link
                href="/manager/inventory"
                className="p-3.5 rounded-xl bg-[#F8F7F4] hover:bg-orange-50/70 border border-black/5 flex items-center justify-between transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <Boxes className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#231812]">
                      {locale === 'en' ? 'FEFO Batch Inventory' : 'Nhập Lô Bánh & Kiểm Date'}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {locale === 'en'
                        ? 'Red/Yellow/Green FEFO alerts'
                        : 'Cảnh báo Đỏ/Vàng/Xanh & nhập lô mới'}
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-stone-400" />
              </Link>

              <Link
                href="/manager/reports"
                className="p-3.5 rounded-xl bg-[#F8F7F4] hover:bg-orange-50/70 border border-black/5 flex items-center justify-between transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#231812]">
                      {locale === 'en' ? 'Branch Reports & CSV' : 'Báo Cáo Doanh Thu & Xuất CSV'}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {locale === 'en'
                        ? 'Download Excel-ready CSV reports'
                        : 'Tải bảng đối soát đơn hàng & doanh thu'}
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-stone-400" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}

export default ManagerDashboardView;
