'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  BarChart3,
  Building2,
  Calendar,
  CreditCard,
  Download,
  Package,
  Receipt,
  RefreshCw,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { staffApi } from '@/services';
import { useAuthStore } from '@/stores';
import { getLocalizedBranchName, useTranslation } from '@/i18n';
import {
  PortalAlertDialog,
  EmptyState,
  IconActionButton,
  PortalDataTable,
  PortalPageHeader,
  RoleBadge,
  type DataTableColumn,
} from '@/components/common';
import { formatCurrencyVND, formatDateTime, formatNumber } from '@/utils/format';
import {
  buildReportCsvFilename,
  downloadCsvFile,
  type CsvCellValue,
} from '@/utils/csvExport';
import { getApiErrorMessage } from '@/utils/error';
import { canUserModifyOrder, resolveOrderStaffName } from '@/utils/posPermissions';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';
import type { StaffSalesReportOrder, StaffSalesReportProduct } from '@/types';

function formatDateYmdVn(date: Date): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

function getDaysAgoYmd(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return formatDateYmdVn(d);
}

function getMonthStartYmd(): string {
  const today = formatDateYmdVn(new Date());
  return `${today.slice(0, 8)}01`;
}

export function StaffSalesReportView() {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const todayYmd = useMemo(() => formatDateYmdVn(new Date()), []);

  const [mode, setMode] = useState<'SINGLE' | 'RANGE'>('SINGLE');
  const [singleDate, setSingleDate] = useState(todayYmd);
  const [fromDate, setFromDate] = useState(getDaysAgoYmd(6));
  const [toDate, setToDate] = useState(todayYmd);
  const [cancellingOrder, setCancellingOrder] = useState<StaffSalesReportOrder | null>(null);

  const queryParams = useMemo(() => {
    if (mode === 'SINGLE') {
      return { date: singleDate || todayYmd };
    }
    return {
      from: fromDate || todayYmd,
      to: toDate || todayYmd,
    };
  }, [mode, singleDate, fromDate, toDate, todayYmd]);

  const { data: report, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['staff-sales-report', queryParams],
    queryFn: () => staffApi.getSalesReport(queryParams),
    staleTime: 15_000,
  });

  useRealtimeEvent(
    [REALTIME_EVENTS.ORDER_CREATED, REALTIME_EVENTS.ORDER_UPDATED],
    () => {
      queryClient.invalidateQueries({ queryKey: ['staff-sales-report'] });
    }
  );

  const productsSold = report?.productsSold ?? [];
  const posOrders = report?.orders ?? [];
  const summary = report?.summary;

  const cancelPosMutation = useMutation({
    mutationFn: (orderId: string) => staffApi.cancelPosOrder(orderId),
    onSuccess: () => {
      toast.success(t.staffPortal.cancelPosSuccessToast);
      setCancellingOrder(null);
      queryClient.invalidateQueries({ queryKey: ['staff-sales-report'] });
      queryClient.invalidateQueries({ queryKey: ['staff-pos-availability'] });
      queryClient.invalidateQueries({ queryKey: ['portal-orders'] });
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Failed to cancel POS order' : 'Không thể hủy đơn POS'
        )
      );
    },
  });
  useTrackGlobalLoading(cancelPosMutation.isPending);

  const cashBreakdown = summary?.paymentMethodBreakdown?.CASH ?? { orders: 0, revenue: 0 };
  const bankBreakdown = summary?.paymentMethodBreakdown?.BANK_TRANSFER ?? {
    orders: 0,
    revenue: 0,
  };

  const branchDisplayName = user?.branch
    ? getLocalizedBranchName(user.branch, locale)
    : locale === 'en'
    ? 'Assigned Branch'
    : 'Chi nhánh trực thuộc';

  const columns: DataTableColumn<StaffSalesReportProduct>[] = useMemo(
    () => [
      {
        key: 'idx',
        header: '#',
        className: 'w-12 text-center font-mono text-stone-400',
        render: (_, index) => index + 1,
      },
      {
        key: 'product',
        header: locale === 'en' ? 'Product / SKU' : 'Sản phẩm / SKU',
        render: (row) => {
          const title =
            locale === 'en' && row.nameEn
              ? row.nameEn
              : row.productName || row.name || row.productId;
          return (
            <div>
              <p className="font-bold text-[#231812]">{title}</p>
              {row.sku && (
                <p className="text-[11px] font-mono text-stone-400">{row.sku}</p>
              )}
            </div>
          );
        },
      },
      {
        key: 'quantity',
        header: locale === 'en' ? 'Units Sold' : 'Số lượng đã bán',
        className: 'text-right font-bold tabular-nums text-[#231812]',
        render: (row) => formatNumber(Number(row.quantitySold ?? row.quantity ?? 0)),
      },
      {
        key: 'revenue',
        header: locale === 'en' ? 'Revenue' : 'Doanh thu',
        className: 'text-right font-semibold tabular-nums text-[#F37021]',
        render: (row) =>
          formatCurrencyVND(Number(row.revenue ?? row.totalRevenue ?? 0), locale),
      },
    ],
    [locale]
  );

  const orderColumns: DataTableColumn<StaffSalesReportOrder>[] = useMemo(
    () => [
      {
        key: 'orderCode',
        header: locale === 'en' ? 'Order' : 'Đơn Hàng',
        className: 'whitespace-nowrap',
        render: (row) => (
          <div className="space-y-0.5">
            <p className="font-mono text-xs font-bold text-[#F37021]">{row.orderCode}</p>
            <p className="text-[11px] font-mono text-stone-400">
              {formatDateTime(row.createdAt, locale)}
            </p>
          </div>
        ),
      },
      {
        key: 'staff',
        header: t.staffPortal.staffColLabel,
        className: 'whitespace-nowrap text-xs',
        render: (row) => {
          const staffName = resolveOrderStaffName(row);
          if (!staffName) {
            return <span className="text-stone-400">—</span>;
          }
          return (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold">
              {staffName}
            </span>
          );
        },
      },
      {
        key: 'payment',
        header: locale === 'en' ? 'Payment' : 'Thanh Toán',
        className: 'whitespace-nowrap text-xs font-semibold text-stone-700',
        render: (row) =>
          row.paymentMethod === 'CASH'
            ? t.staffPortal.posPaymentCash
            : t.staffPortal.posPaymentBank,
      },
      {
        key: 'status',
        header: locale === 'en' ? 'Status' : 'Trạng Thái',
        className: 'whitespace-nowrap',
        render: (row) => (
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
              row.status === 'CANCELLED'
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            {t.ordersPage.statuses[row.status]}
          </span>
        ),
      },
      {
        key: 'totalAmount',
        header: locale === 'en' ? 'Amount' : 'Tổng Tiền',
        headerClassName: 'text-right',
        className: 'text-right whitespace-nowrap font-semibold tabular-nums text-[#231812]',
        render: (row) => formatCurrencyVND(row.totalAmount, locale),
      },
      {
        key: 'actions',
        header: locale === 'en' ? 'Action' : 'Thao Tác',
        stickyRight: true,
        headerClassName: 'text-right',
        className: 'text-right whitespace-nowrap',
        render: (row) => {
          const canCancel =
            row.status !== 'CANCELLED' && canUserModifyOrder(row, user);
          if (!canCancel) {
            return <span className="text-xs text-stone-300">—</span>;
          }
          return (
            <div className="inline-flex items-center justify-end">
              <IconActionButton
                icon={<XCircle className="w-3.5 h-3.5" />}
                label={t.staffPortal.cancelPosBtn}
                tone="danger"
                onClick={() => setCancellingOrder(row)}
              />
            </div>
          );
        },
      },
    ],
    [locale, t, user]
  );

  const applyPresetToday = () => {
    setMode('SINGLE');
    setSingleDate(todayYmd);
  };

  const applyPreset7d = () => {
    setMode('RANGE');
    setFromDate(getDaysAgoYmd(6));
    setToDate(todayYmd);
  };

  const applyPresetMonth = () => {
    setMode('RANGE');
    setFromDate(getMonthStartYmd());
    setToDate(todayYmd);
  };

  const reportDateSlug =
    mode === 'SINGLE'
      ? singleDate || todayYmd
      : `${fromDate || todayYmd}_${toDate || todayYmd}`;

  const handleExportProductsCsv = () => {
    const headers =
      locale === 'en'
        ? ['SKU', 'Product Name', 'Units Sold', 'Revenue (VND)']
        : ['Mã SKU', 'Tên Sản Phẩm', 'Số Lượng Đã Bán', 'Doanh Thu (VND)'];
    const rows: CsvCellValue[][] = productsSold.map((row) => [
      row.sku || '',
      locale === 'en' && row.nameEn
        ? row.nameEn
        : row.productName || row.name || row.productId,
      Number(row.quantitySold ?? row.quantity ?? 0),
      Number(row.revenue ?? row.totalRevenue ?? 0),
    ]);
    downloadCsvFile(
      buildReportCsvFilename('cobi-bread-staff-products', reportDateSlug),
      headers,
      rows
    );
    toast.success(
      locale === 'en'
        ? `Exported ${rows.length} product row(s) to CSV!`
        : `Đã xuất ${rows.length} dòng sản phẩm ra file CSV!`
    );
  };

  const handleExportOrdersCsv = () => {
    const headers =
      locale === 'en'
        ? ['Order Code', 'Created At', 'Staff', 'Payment Method', 'Status', 'Total Amount (VND)']
        : ['Mã Đơn', 'Thời Gian', 'Nhân Viên', 'Thanh Toán', 'Trạng Thái', 'Tổng Tiền (VND)'];
    const rows: CsvCellValue[][] = posOrders.map((row) => [
      row.orderCode,
      formatDateTime(row.createdAt, 'vi'),
      resolveOrderStaffName(row) || '',
      row.paymentMethod,
      row.status,
      Number(row.totalAmount ?? 0),
    ]);
    downloadCsvFile(
      buildReportCsvFilename('cobi-bread-staff-orders', reportDateSlug),
      headers,
      rows
    );
    toast.success(
      locale === 'en'
        ? `Exported ${rows.length} POS order(s) to CSV!`
        : `Đã xuất ${rows.length} đơn POS ra file CSV!`
    );
  };

  return (
    <div className="space-y-4">
      <PortalPageHeader
        compact
        badge={t.staffPortal.salesBadge}
        badgeExtra={
          <div className="flex items-center gap-2 flex-wrap">
            <RoleBadge role="STAFF" compact hideIcon />
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-700 text-[11px] font-semibold">
              {branchDisplayName}
            </span>
          </div>
        }
        title={t.staffPortal.salesTitle}
        description={t.staffPortal.salesDesc}
        icon={<BarChart3 className="w-5 h-5" />}
        rightSlot={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleExportProductsCsv}
              disabled={productsSold.length === 0}
              className="h-10 px-3.5 rounded-xl bg-white border border-stone-200 text-xs font-semibold text-stone-700 hover:border-orange-500 hover:text-orange-700 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{locale === 'en' ? 'Export Products CSV' : 'Xuất CSV SP'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportOrdersCsv}
              disabled={posOrders.length === 0}
              className="h-10 px-3.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{locale === 'en' ? 'Export Orders CSV' : 'Xuất CSV Đơn'}</span>
            </button>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-10 px-3.5 rounded-xl bg-white border border-stone-200 text-xs font-semibold text-stone-700 hover:border-orange-500 hover:text-orange-700 inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{locale === 'en' ? 'Refresh' : 'Làm mới'}</span>
            </button>
          </div>
        }
      />

      {/* Date Filter Bar */}
      <div className="bg-white rounded-2xl border border-black/5 p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => setMode('SINGLE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'SINGLE'
                  ? 'bg-[#231812] text-white'
                  : 'text-stone-600 hover:text-[#231812]'
              }`}
            >
              {t.staffPortal.salesModeSingle}
            </button>
            <button
              type="button"
              onClick={() => setMode('RANGE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'RANGE'
                  ? 'bg-[#231812] text-white'
                  : 'text-stone-600 hover:text-[#231812]'
              }`}
            >
              {t.staffPortal.salesModeRange}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'SINGLE' ? (
              <label className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/80 px-3 h-9 text-xs font-semibold text-stone-700">
                <Calendar className="w-3.5 h-3.5 text-orange-600" aria-hidden="true" />
                <input
                  type="date"
                  value={singleDate}
                  max={todayYmd}
                  aria-label={locale === 'en' ? 'Report date' : 'Ngày báo cáo'}
                  onChange={(e) => setSingleDate(e.target.value)}
                  className="bg-transparent font-semibold text-[var(--foreground)] rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/35"
                />
              </label>
            ) : (
              <>
                <label className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/80 px-3 h-9 text-xs font-semibold text-stone-700">
                  <span>{locale === 'en' ? 'From' : 'Từ'}</span>
                  <input
                    type="date"
                    value={fromDate}
                    max={toDate || todayYmd}
                    aria-label={locale === 'en' ? 'From date' : 'Từ ngày'}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="bg-transparent font-semibold text-[var(--foreground)] rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/35"
                  />
                </label>
                <label className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/80 px-3 h-9 text-xs font-semibold text-stone-700">
                  <span>{locale === 'en' ? 'To' : 'Đến'}</span>
                  <input
                    type="date"
                    value={toDate}
                    min={fromDate}
                    max={todayYmd}
                    aria-label={locale === 'en' ? 'To date' : 'Đến ngày'}
                    onChange={(e) => setToDate(e.target.value)}
                    className="bg-transparent font-semibold text-[var(--foreground)] rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/35"
                  />
                </label>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={applyPresetToday}
            className={`h-8 px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              mode === 'SINGLE' && singleDate === todayYmd
                ? 'bg-[#231812] text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {t.staffPortal.salesPresetToday}
          </button>
          <button
            type="button"
            onClick={applyPreset7d}
            className={`h-8 px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              mode === 'RANGE' && fromDate === getDaysAgoYmd(6) && toDate === todayYmd
                ? 'bg-[#231812] text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {t.staffPortal.salesPreset7d}
          </button>
          <button
            type="button"
            onClick={applyPresetMonth}
            className={`h-8 px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              mode === 'RANGE' && fromDate === getMonthStartYmd() && toDate === todayYmd
                ? 'bg-[#231812] text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {t.staffPortal.salesPresetMonth}
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-black/5 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>{t.staffPortal.salesTotalRevenue}</span>
            <Banknote className="w-4 h-4 text-[#F37021]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#231812] tabular-nums">
            {formatCurrencyVND(summary?.totalRevenue ?? 0, locale)}
          </p>
          {report?.range && (
            <p className="mt-1 text-[11px] text-stone-400 font-mono">
              {report.range.from === report.range.to
                ? report.range.from
                : `${report.range.from} → ${report.range.to}`}
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-black/5 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>{t.staffPortal.salesTotalOrders}</span>
            <Receipt className="w-4 h-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#231812] tabular-nums">
            {formatNumber(summary?.totalOrders ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-stone-400">
            {locale === 'en' ? 'Completed counter orders' : 'Đơn bán hàng hoàn tất'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-black/5 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>{t.staffPortal.salesTotalItems}</span>
            <Package className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#231812] tabular-nums">
            {formatNumber(summary?.totalItemsSold ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-stone-400">
            {formatNumber(productsSold.length)}{' '}
            {locale === 'en' ? 'distinct SKUs' : 'dòng bánh khác nhau'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-black/5 p-4 shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>{t.staffPortal.salesPaymentSplit}</span>
            <CreditCard className="w-4 h-4 text-amber-600" />
          </div>
          <div className="flex items-center justify-between text-xs pt-1">
            <span className="font-semibold text-emerald-700">
              {locale === 'en' ? 'Cash' : 'Tiền mặt'} ({cashBreakdown.orders})
            </span>
            <span className="font-semibold text-[#231812] tabular-nums">
              {formatCurrencyVND(cashBreakdown.revenue, locale)}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-sky-700">
              {locale === 'en' ? 'Bank' : 'Chuyển khoản'} ({bankBreakdown.orders})
            </span>
            <span className="font-semibold text-[#231812] tabular-nums">
              {formatCurrencyVND(bankBreakdown.revenue, locale)}
            </span>
          </div>
        </div>
      </div>

      {/* Products Sold Table */}
      <PortalDataTable
        columns={columns}
        data={productsSold}
        keyExtractor={(row, idx) => `${row.productId}-${idx}`}
        isLoading={isLoading}
        emptyState={
          <div className="bg-white rounded-2xl border border-black/5 p-8">
            <EmptyState
              icon={<BarChart3 className="w-8 h-8" />}
              title={t.staffPortal.salesEmptyTitle}
              description={t.staffPortal.salesEmptyDesc}
            />
          </div>
        }
      />

      {/* POS Orders Table with Staff Attribution */}
      {posOrders.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold text-[#231812] flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#F37021]" />
              <span>
                {t.staffPortal.salesOrdersTitle} ({formatNumber(posOrders.length)})
              </span>
            </h2>
          </div>
          <PortalDataTable
            columns={orderColumns}
            data={posOrders}
            keyExtractor={(row) => row.id}
            isLoading={isLoading}
          />
        </div>
      )}

      <PortalAlertDialog
        open={Boolean(cancellingOrder)}
        title={t.staffPortal.cancelPosConfirmTitle}
        subtitle={cancellingOrder?.orderCode}
        description={t.staffPortal.cancelPosConfirmDesc}
        confirmLabel={t.staffPortal.cancelPosBtn}
        variant="danger"
        isPending={cancelPosMutation.isPending}
        onCancel={() => {
          if (!cancelPosMutation.isPending) setCancellingOrder(null);
        }}
        onConfirm={() => {
          if (cancellingOrder) {
            cancelPosMutation.mutate(cancellingOrder.id);
          }
        }}
      />
    </div>
  );
}

export default StaffSalesReportView;
