'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCheck,
  ClipboardCheck,
  Eye,
  Loader2,
  Plus,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { branchesApi, inventoryApi, productsApi, staffApi } from '@/services';
import { useAuthStore } from '@/stores';
import { getLocalizedBranchName, getLocalizedProductName, useTranslation } from '@/i18n';
import {
  AdminListShell,
  BranchSelect,
  EmptyState,
  PortalDataTable,
  PortalModal,
  PortalPageHeader,
  RoleBadge,
  TablePagination,
  type DataTableColumn,
} from '@/components/common';
import { formatDateTime, formatNumber } from '@/utils/format';
import {
  isStockReportOwner,
  resolveStockReportReporterName,
} from '@/utils/posPermissions';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import type { StockReport, StockReportItemInput, StockReportStatus } from '@/types';

export interface StockReportsBoardProps {
  mode: 'STAFF' | 'MANAGER' | 'ADMIN';
}

interface DraftRow {
  selected: boolean;
  remainingQty: string;
  restockQty: string;
  note: string;
}

export function StockReportsBoard({ mode }: StockReportsBoardProps) {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const userBranchId = user?.branchId || '';

  const [statusFilter, setStatusFilter] = useState<'ALL' | StockReportStatus>('ALL');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [selectedReport, setSelectedReport] = useState<StockReport | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [reportNote, setReportNote] = useState('');

  const { data: branches = [] } = useQuery({
    queryKey: ['branches-list-stock-reports'],
    queryFn: () => branchesApi.getAll({ includeInactive: false }),
    enabled: mode === 'ADMIN',
    staleTime: 60_000,
  });

  const { data: reportsResponse, isLoading } = useQuery({
    queryKey: [
      'stock-reports-list',
      mode,
      branchFilter,
      statusFilter,
      page,
      pageSize,
    ],
    queryFn: () =>
      staffApi.listStockReports({
        branchId:
          mode === 'ADMIN' && branchFilter !== 'ALL' ? branchFilter || undefined : undefined,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        page,
        limit: pageSize,
      }),
    placeholderData: (prev) => prev,
  });

  const { data: productsData } = useQuery({
    queryKey: ['stock-report-products', locale],
    queryFn: () => productsApi.getAll({ limit: 100, lang: locale }),
    enabled: mode === 'STAFF' && createOpen,
    staleTime: 30_000,
  });

  const { data: branchAvailability } = useQuery({
    queryKey: ['stock-report-branch-availability', userBranchId, locale],
    queryFn: () => inventoryApi.getBranchAvailabilitySnapshot(userBranchId, locale),
    enabled: mode === 'STAFF' && createOpen && Boolean(userBranchId),
    staleTime: 10_000,
  });

  useRealtimeEvent([REALTIME_EVENTS.INVENTORY_UPDATED], () => {
    queryClient.invalidateQueries({ queryKey: ['stock-reports-list'] });
  });

  const reports = reportsResponse?.data ?? [];
  const meta = reportsResponse?.meta ?? {
    total: 0,
    page,
    limit: pageSize,
    totalPages: 0,
  };

  const activeProducts = useMemo(() => {
    const raw = productsData?.data ?? [];
    const q = productSearch.trim().toLowerCase();
    return raw
      .filter((p) => p.isActive !== false)
      .filter((p) => {
        if (!q) return true;
        const localized = getLocalizedProductName(p, locale).toLowerCase();
        return (
          localized.includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
        );
      });
  }, [productsData, productSearch, locale]);

  const markReadMutation = useMutation({
    mutationFn: (id: string) => staffApi.markStockReportRead(id),
    onSuccess: (updated) => {
      toast.success(t.staffPortal.stockMarkReadSuccess);
      queryClient.invalidateQueries({ queryKey: ['stock-reports-list'] });
      setSelectedReport((prev) => (prev && prev.id === updated.id ? updated : prev));
    },
    onError: (err: unknown) => {
      const apiMsg = (err as { response?: { data?: { message?: string | string[] } } })
        ?.response?.data?.message;
      toast.error(
        (Array.isArray(apiMsg) ? apiMsg[0] : apiMsg) ||
          (locale === 'en'
            ? 'Unable to mark stock report as read.'
            : 'Không thể đánh dấu đã đọc báo cáo tồn kho.')
      );
    },
  });

  const createMutation = useMutation({
    mutationFn: (items: StockReportItemInput[]) =>
      staffApi.createStockReport({
        branchId: userBranchId || undefined,
        items,
        note: reportNote.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success(t.staffPortal.stockCreateSuccess);
      setCreateOpen(false);
      setDrafts({});
      setReportNote('');
      setProductSearch('');
      setPage(1);
      queryClient.invalidateQueries({ queryKey: ['stock-reports-list'] });
    },
    onError: (err: unknown) => {
      const apiMsg = (err as { response?: { data?: { message?: string | string[] } } })
        ?.response?.data?.message;
      toast.error(
        (Array.isArray(apiMsg) ? apiMsg[0] : apiMsg) ||
          (locale === 'en'
            ? 'Failed to submit stock report.'
            : 'Không thể gửi báo cáo tồn kho.')
      );
    },
  });

  const updateDraft = (productId: string, patch: Partial<DraftRow>, defaultStock: number) => {
    setDrafts((prev) => {
      const existing = prev[productId] ?? {
        selected: true,
        remainingQty: String(defaultStock),
        restockQty: '',
        note: '',
      };
      return {
        ...prev,
        [productId]: {
          ...existing,
          ...patch,
        },
      };
    });
  };

  const selectedDraftItems = useMemo(() => {
    const items: StockReportItemInput[] = [];
    for (const [productId, row] of Object.entries(drafts)) {
      if (!row.selected) continue;
      const remaining = Math.max(0, Math.floor(Number(row.remainingQty) || 0));
      const restockParsed = row.restockQty.trim() !== '' ? Math.max(0, Math.floor(Number(row.restockQty) || 0)) : undefined;
      items.push({
        productId,
        remainingQty: remaining,
        ...(restockParsed !== undefined ? { restockQty: restockParsed } : {}),
        ...(row.note.trim() ? { note: row.note.trim() } : {}),
      });
    }
    return items;
  }, [drafts]);

  const handleCreateSubmit = () => {
    if (selectedDraftItems.length === 0) {
      toast.error(
        locale === 'en'
          ? 'Select at least one product to include in the stock report.'
          : 'Vui lòng chọn ít nhất 1 sản phẩm để gửi báo cáo tồn kho.'
      );
      return;
    }
    createMutation.mutate(selectedDraftItems);
  };

  const branchDisplayName = user?.branch
    ? getLocalizedBranchName(user.branch, locale)
    : locale === 'en'
    ? 'Assigned Branch'
    : 'Chi nhánh trực thuộc';

  const columns: DataTableColumn<StockReport>[] = useMemo(() => {
    const cols: DataTableColumn<StockReport>[] = [
      {
        key: 'createdAt',
        header: t.staffPortal.stockColTime,
        className: 'whitespace-nowrap text-xs font-mono text-stone-600',
        render: (row) => formatDateTime(row.createdAt, locale),
      },
    ];

    if (mode === 'ADMIN') {
      cols.push({
        key: 'branch',
        header: t.staffPortal.stockColBranch,
        className: 'text-xs font-bold text-[#231812]',
        render: (row) =>
          row.branch ? getLocalizedBranchName(row.branch, locale) : row.branchId,
      });
    }

    cols.push(
      {
        key: 'staff',
        header: t.staffPortal.stockColStaff,
        render: (row) => {
          const reporterName = resolveStockReportReporterName(row) || '—';
          const isMine = isStockReportOwner(row, user);
          return (
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-bold text-[#231812]">{reporterName}</p>
                {mode === 'STAFF' && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      isMine
                        ? 'bg-orange-50 text-[#B45309] border-orange-200'
                        : 'bg-stone-100 text-stone-500 border-stone-200'
                    }`}
                  >
                    {isMine
                      ? t.staffPortal.myReportBadge
                      : t.staffPortal.readOnlyBadge}
                  </span>
                )}
              </div>
              {row.staff?.email && (
                <p className="text-[11px] text-stone-400">{row.staff.email}</p>
              )}
            </div>
          );
        },
      },
      {
        key: 'summary',
        header: t.staffPortal.stockColSummary,
        render: (row) => {
          const itemCount = row.items?.length ?? 0;
          const totalRestock = (row.items ?? []).reduce(
            (sum, i) => sum + Number(i.restockQty || 0),
            0
          );
          return (
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-[#231812]">
                {formatNumber(itemCount)} {locale === 'en' ? 'products' : 'sản phẩm'}
              </p>
              {totalRestock > 0 && (
                <p className="text-[11px] font-semibold text-[#F37021]">
                  {locale === 'en' ? 'Restock request:' : 'Đề xuất nhập:'}{' '}
                  +{formatNumber(totalRestock)}
                </p>
              )}
            </div>
          );
        },
      },
      {
        key: 'note',
        header: t.staffPortal.stockColNote,
        className: 'max-w-[220px]',
        render: (row) => (
          <p className="text-xs text-stone-600 line-clamp-2">{row.note || '—'}</p>
        ),
      },
      {
        key: 'status',
        header: t.staffPortal.stockColStatus,
        className: 'whitespace-nowrap',
        render: (row) =>
          row.status === 'READ' ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
              <CheckCheck className="w-3.5 h-3.5" />
              {t.staffPortal.stockStatusRead}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              {t.staffPortal.stockStatusNew}
            </span>
          ),
      },
      {
        key: 'actions',
        header: t.staffPortal.stockColActions,
        className: 'whitespace-nowrap text-right',
        render: (row) => (
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedReport(row)}
              className="h-8 px-2.5 rounded-lg border border-stone-200 bg-white text-xs font-bold text-stone-700 hover:border-[#F37021] hover:text-[#F37021] inline-flex items-center gap-1 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{locale === 'en' ? 'View' : 'Xem'}</span>
            </button>
            {mode !== 'STAFF' && row.status === 'NEW' && (
              <button
                type="button"
                disabled={markReadMutation.isPending}
                onClick={() => markReadMutation.mutate(row.id)}
                className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{t.staffPortal.stockMarkReadBtn}</span>
              </button>
            )}
          </div>
        ),
      }
    );

    return cols;
  }, [t, locale, mode, markReadMutation, user]);

  return (
    <AdminListShell
      header={
        <PortalPageHeader
          compact
          badge={t.staffPortal.stockBadge}
          badgeExtra={
            mode !== 'ADMIN' ? (
              <div className="flex items-center gap-2 flex-wrap">
                <RoleBadge
                  role={mode === 'STAFF' ? 'STAFF' : 'BRANCH_MANAGER'}
                  compact
                />
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[11px] font-bold">
                  <Building2 className="w-3 h-3 text-[#F37021]" />
                  {branchDisplayName}
                </span>
              </div>
            ) : undefined
          }
          title={
            mode === 'STAFF'
              ? t.staffPortal.stockTitleStaff
              : t.staffPortal.stockTitleManage
          }
          description={
            mode === 'STAFF'
              ? t.staffPortal.stockDescStaff
              : t.staffPortal.stockDescManage
          }
          icon={<ClipboardCheck className="w-5 h-5" />}
          actionLabel={mode === 'STAFF' ? t.staffPortal.stockCreateBtn : undefined}
          actionIcon={mode === 'STAFF' ? <Plus className="w-4 h-4" /> : undefined}
          onAction={mode === 'STAFF' ? () => setCreateOpen(true) : undefined}
        />
      }
      toolbar={
        <div className="bg-white rounded-2xl border border-black/5 p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { key: 'ALL', label: t.staffPortal.stockFilterAll },
                { key: 'NEW', label: t.staffPortal.stockStatusNew },
                { key: 'READ', label: t.staffPortal.stockStatusRead },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
                className={`h-9 px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  statusFilter === tab.key
                    ? 'bg-[#231812] text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {mode === 'ADMIN' && (
            <div className="w-full sm:w-64">
              <BranchSelect
                branches={branches}
                value={branchFilter}
                onValueChange={(val) => {
                  setBranchFilter(val);
                  setPage(1);
                }}
                allValue="ALL"
                allLabel={locale === 'en' ? 'All branches' : 'Tất cả chi nhánh'}
              />
            </div>
          )}
        </div>
      }
    >
      <PortalDataTable
        fillHeight
        stickyHeader
        columns={columns}
        data={reports}
        keyExtractor={(row) => row.id}
        isLoading={isLoading}
        emptyState={
          <EmptyState
            icon={<ClipboardCheck className="w-8 h-8" />}
            title={t.staffPortal.stockEmptyTitle}
            description={t.staffPortal.stockEmptyDesc}
          />
        }
        footer={
          <TablePagination
            currentPage={meta.page || page}
            totalItems={meta.total}
            pageSize={meta.limit || pageSize}
            totalPagesOverride={meta.totalPages}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
            itemLabel={locale === 'en' ? 'reports' : 'báo cáo'}
          />
        }
      />

      {/* Detail Modal */}
      <PortalModal
        open={Boolean(selectedReport)}
        onOpenChange={(open) => {
          if (!open) setSelectedReport(null);
        }}
        title={t.staffPortal.stockDetailTitle}
        description={
          selectedReport ? formatDateTime(selectedReport.createdAt, locale) : undefined
        }
        icon={<ClipboardCheck className="w-4 h-4" />}
        maxWidth="2xl"
        footer={
          <div className="flex items-center justify-end gap-2.5 w-full">
            <button
              type="button"
              onClick={() => setSelectedReport(null)}
              className="h-10 px-4 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-600 hover:bg-stone-100 cursor-pointer"
            >
              {locale === 'en' ? 'Close' : 'Đóng'}
            </button>
            {mode !== 'STAFF' && selectedReport?.status === 'NEW' && (
              <button
                type="button"
                disabled={markReadMutation.isPending}
                onClick={() => markReadMutation.mutate(selectedReport.id)}
                className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {markReadMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCheck className="w-3.5 h-3.5" />
                )}
                <span>{t.staffPortal.stockMarkReadBtn}</span>
              </button>
            )}
          </div>
        }
      >
        {selectedReport && (
          <div className="space-y-4 text-xs sm:text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-[#FAF7F2] border border-stone-200/70 p-3.5 text-xs">
              <div>
                <p className="text-stone-400 font-semibold">
                  {t.staffPortal.stockColBranch}
                </p>
                <p className="font-bold text-[#231812]">
                  {selectedReport.branch
                    ? getLocalizedBranchName(selectedReport.branch, locale)
                    : selectedReport.branchId}
                </p>
              </div>
              <div>
                <p className="text-stone-400 font-semibold">
                  {t.staffPortal.stockColStaff}
                </p>
                <p className="font-bold text-[#231812]">
                  {resolveStockReportReporterName(selectedReport) || '—'}
                </p>
                {selectedReport.staff?.email && (
                  <p className="text-[11px] text-stone-500">
                    {selectedReport.staff.email}
                  </p>
                )}
              </div>
              <div>
                <p className="text-stone-400 font-semibold">
                  {t.staffPortal.stockColStatus}
                </p>
                <p className="font-bold text-[#231812]">
                  {selectedReport.status === 'READ'
                    ? t.staffPortal.stockStatusRead
                    : t.staffPortal.stockStatusNew}
                </p>
                {selectedReport.readAt && (
                  <p className="text-[11px] text-emerald-700">
                    {selectedReport.readBy?.fullName
                      ? `${selectedReport.readBy.fullName} • `
                      : ''}
                    {formatDateTime(selectedReport.readAt, locale)}
                  </p>
                )}
              </div>
            </div>

            {selectedReport.note && (
              <div className="rounded-xl border border-stone-200 bg-white p-3 text-xs">
                <p className="text-[11px] font-bold uppercase text-stone-400 mb-1">
                  {t.staffPortal.stockColNote}
                </p>
                <p className="text-[#231812] whitespace-pre-wrap">
                  {selectedReport.note}
                </p>
              </div>
            )}

            <div className="rounded-xl border border-stone-200 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8F7F4] text-[11px] font-bold uppercase text-stone-500 border-b border-stone-200">
                  <tr>
                    <th className="px-3 py-2.5">
                      {locale === 'en' ? 'Product / SKU' : 'Sản phẩm / SKU'}
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      {locale === 'en' ? 'Remaining' : 'Tồn thực tế'}
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      {locale === 'en' ? 'Restock Req' : 'Đề xuất nhập'}
                    </th>
                    <th className="px-3 py-2.5">
                      {locale === 'en' ? 'Note' : 'Ghi chú'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {(selectedReport.items || []).map((item, idx) => (
                    <tr key={item.id || `${item.productId}-${idx}`}>
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-[#231812]">
                          {item.product
                            ? getLocalizedProductName(item.product, locale)
                            : locale === 'en' && item.nameEn
                            ? item.nameEn
                            : item.name || item.productId}
                        </p>
                        {(item.product?.sku || item.sku) && (
                          <p className="text-[11px] font-mono text-stone-400">
                            {item.product?.sku || item.sku}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                        {formatNumber(item.remainingQty)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold tabular-nums text-[#F37021]">
                        {item.restockQty != null ? `+${formatNumber(item.restockQty)}` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-stone-600">{item.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </PortalModal>

      {/* Create Stock Report Modal (STAFF only) */}
      {mode === 'STAFF' && (
        <PortalModal
          open={createOpen}
          onOpenChange={setCreateOpen}
          title={t.staffPortal.stockModalTitle}
          description={t.staffPortal.stockModalDesc}
          icon={<ClipboardCheck className="w-4 h-4" />}
          maxWidth="3xl"
          submitLabel={
            locale === 'en'
              ? `Submit Report (${selectedDraftItems.length})`
              : `Gửi báo tồn (${selectedDraftItems.length})`
          }
          onSubmit={handleCreateSubmit}
          isPending={createMutation.isPending}
        >
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder={t.staffPortal.posSearchPlaceholder}
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-stone-200 bg-[#FAF7F2]/60 text-xs sm:text-sm focus:outline-none focus:border-[#F37021] focus:bg-white"
              />
            </div>

            <div className="max-h-[340px] overflow-y-auto rounded-xl border border-stone-200 divide-y divide-stone-100">
              {activeProducts.map((product) => {
                const systemStock = Number(
                  branchAvailability?.availabilityMap?.[product.id] ?? 0
                );
                const draft = drafts[product.id];
                const isSelected = Boolean(draft?.selected);
                const label = getLocalizedProductName(product, locale);

                return (
                  <div
                    key={product.id}
                    className={`p-3 flex flex-col sm:flex-row sm:items-center gap-2.5 justify-between ${
                      isSelected ? 'bg-orange-50/40' : 'bg-white'
                    }`}
                  >
                    <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) =>
                          updateDraft(
                            product.id,
                            { selected: e.target.checked },
                            systemStock
                          )
                        }
                        className="mt-1 rounded border-stone-300 accent-[#F37021]"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#231812] truncate">
                          {label}
                        </p>
                        <p className="text-[11px] text-stone-400 font-mono">
                          {product.sku} •{' '}
                          {locale === 'en' ? 'System:' : 'Hệ thống:'}{' '}
                          <strong className="text-stone-600">{systemStock}</strong>
                        </p>
                      </div>
                    </label>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <div className="w-24">
                        <label className="block text-[10px] font-bold text-stone-500">
                          {locale === 'en' ? 'Remaining' : 'Tồn thực tế'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={draft ? draft.remainingQty : String(systemStock)}
                          onChange={(e) =>
                            updateDraft(
                              product.id,
                              { selected: true, remainingQty: e.target.value },
                              systemStock
                            )
                          }
                          className="w-full h-8 px-2 rounded-lg border border-stone-200 bg-white text-xs font-bold tabular-nums"
                        />
                      </div>
                      <div className="w-24">
                        <label className="block text-[10px] font-bold text-stone-500">
                          {locale === 'en' ? 'Restock' : 'Đề xuất nhập'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="0"
                          value={draft?.restockQty ?? ''}
                          onChange={(e) =>
                            updateDraft(
                              product.id,
                              { selected: true, restockQty: e.target.value },
                              systemStock
                            )
                          }
                          className="w-full h-8 px-2 rounded-lg border border-stone-200 bg-white text-xs font-bold tabular-nums"
                        />
                      </div>
                      <div className="w-36">
                        <label className="block text-[10px] font-bold text-stone-500">
                          {locale === 'en' ? 'Item note' : 'Ghi chú món'}
                        </label>
                        <input
                          type="text"
                          value={draft?.note ?? ''}
                          onChange={(e) =>
                            updateDraft(
                              product.id,
                              { selected: true, note: e.target.value },
                              systemStock
                            )
                          }
                          placeholder={locale === 'en' ? 'Optional' : 'Tùy chọn'}
                          className="w-full h-8 px-2 rounded-lg border border-stone-200 bg-white text-xs"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#231812] mb-1.5">
                {locale === 'en'
                  ? 'Shift Summary Note (Optional)'
                  : 'Ghi chú chung cuối ca (tùy chọn)'}
              </label>
              <textarea
                rows={2}
                value={reportNote}
                onChange={(e) => setReportNote(e.target.value)}
                placeholder={
                  locale === 'en'
                    ? 'E.g. Fresh cream bread sold out early, recommend extra batch tomorrow...'
                    : 'VD: Bánh kem tươi bán hết sớm, đề xuất tăng lô sáng mai...'
                }
                className="w-full rounded-xl border border-stone-200 bg-white p-3 text-xs sm:text-sm focus:outline-none focus:border-[#F37021]"
              />
            </div>
          </div>
        </PortalModal>
      )}
    </AdminListShell>
  );
}

export default StockReportsBoard;
