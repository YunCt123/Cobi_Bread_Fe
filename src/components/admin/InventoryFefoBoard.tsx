'use client';

import { formatDateTime } from '@/utils/format';
import { getApiErrorMessage } from '@/utils/error';
import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { parseInventoryTabParam } from '@/utils/portalDeepLinks';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { SEARCH_DEBOUNCE_MS, useDebounce } from '@/hooks/useDebounce';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';
import { toast } from 'sonner';
import {
  Boxes,
  Plus,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Store,
  Calendar,
  Search,
  PackageMinus,
  Truck,
  PackageCheck,
  Loader2,
  Trash2,
} from 'lucide-react';
import {
  AdminListShell,
  PortalPageHeader,
  PortalDialog,
  PortalDataTable,
  TablePagination,
  BranchSelect,
  EmptyState,
  FilterPills,
  IconActionButton,
  type DataTableColumn,
} from '@/components/common';
import { BATCH_STATUS_STYLES } from '@/constants/status';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { branchesApi, inventoryApi, productsApi } from '@/services';
import { useAuthStore } from '@/stores/auth.store';
import { useAdminScopeStore } from '@/stores/adminScope.store';
import {
  BatchStatus,
  Branch,
  CreateInventoryBatchInput,
  InventoryAlertsResponse,
  InventoryBatch,
  Product,
} from '@/types';
import { getStorageBadge } from '@/components/storefront/ProductCard';
import {
  useTranslation,
  getLocalizedProductName,
  getLocalizedBranchName,
} from '@/i18n';
import { REALTIME_EVENTS } from '@/lib/realtimeHelpers';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';

interface InventoryFefoBoardProps {
  mode: 'ADMIN' | 'MANAGER';
  branchName?: string | null;
  defaultBranchId?: string | null;
}

type RiskLevel = 'URGENT' | 'WARNING' | 'HEALTHY';
type QuickTab =
  | 'ALL'
  | 'IN_TRANSIT'
  | 'AVAILABLE'
  | 'EXPIRED'
  | 'DISPOSED'
  | 'NEAR_EXPIRY'
  | 'LOW_STOCK';

function getBatchFefoRisk(expiresAt: string, locale: 'vi' | 'en'): {
  level: RiskLevel;
  hoursLeft: number;
  label: string;
  countdown: string;
  rowClass: string;
  badgeClass: string;
} {
  const now = Date.now();
  const expMs = new Date(expiresAt).getTime();
  const diffHours = (expMs - now) / (1000 * 60 * 60);

  if (diffHours <= 0) {
    return {
      level: 'URGENT',
      hoursLeft: diffHours,
      label: locale === 'en' ? 'Expired' : 'Hết hạn',
      countdown: locale === 'en' ? 'Expired' : 'Đã hết hạn',
      rowClass: 'bg-red-50/35 hover:bg-red-50/55',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
    };
  }

  if (diffHours <= 24) {
    const hrs = Math.max(1, Math.round(diffHours));
    return {
      level: 'URGENT',
      hoursLeft: diffHours,
      label: locale === 'en' ? 'Urgent (≤ 24h)' : 'Khẩn ≤ 24h',
      countdown: locale === 'en' ? `${hrs}h left` : `Còn ~${hrs} giờ`,
      rowClass: 'bg-red-50/25 hover:bg-red-50/45',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
    };
  }

  if (diffHours <= 48) {
    const hrs = Math.round(diffHours);
    return {
      level: 'WARNING',
      hoursLeft: diffHours,
      label: locale === 'en' ? 'Near Expiry (≤ 48h)' : 'Cận date ≤ 2 ngày',
      countdown: locale === 'en' ? `${hrs}h left` : `Còn ~${hrs} giờ`,
      rowClass: 'bg-amber-50/25 hover:bg-amber-50/45',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }

  const days = Math.floor(diffHours / 24);
  return {
    level: 'HEALTHY',
    hoursLeft: diffHours,
    label: locale === 'en' ? 'Good (> 48h)' : 'Còn hạn tốt',
    countdown: locale === 'en' ? `${days}d left` : `Còn ${days} ngày`,
    rowClass: 'hover:bg-stone-50/70',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
}

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export default function InventoryFefoBoard({
  mode,
  branchName,
  defaultBranchId,
}: InventoryFefoBoardProps) {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const highlightParam = searchParams.get('highlight')?.trim() || '';
  const initialTabFromUrl: QuickTab = parseInventoryTabParam(searchParams.get('tab'));
  const { user } = useAuthStore();
  const { t, locale } = useTranslation();

  const isManagerRole = mode === 'MANAGER' || user?.role === 'BRANCH_MANAGER';
  const managerBranchId = defaultBranchId || user?.branchId || '';

  const globalBranchId = useAdminScopeStore((s) => s.selectedBranchId);
  const selectedBranchId = globalBranchId === 'ALL' ? '' : globalBranchId;
  const [tabDraft, setTabDraft] = useState<{ base: string; value: QuickTab }>({
    base: initialTabFromUrl,
    value: initialTabFromUrl,
  });
  const quickTab =
    tabDraft.base === initialTabFromUrl ? tabDraft.value : initialTabFromUrl;
  const setQuickTab = (val: QuickTab) =>
    setTabDraft({ base: initialTabFromUrl, value: val });
  const [searchDraft, setSearchDraft] = useState({
    base: highlightParam,
    value: highlightParam,
  });
  const searchInput =
    searchDraft.base === highlightParam ? searchDraft.value : highlightParam;
  const setSearchInput = (val: string) =>
    setSearchDraft({ base: highlightParam, value: val });
  const debouncedSearch = useDebounce(
    searchInput.trim().toLowerCase(),
    SEARCH_DEBOUNCE_MS
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [receivingBatchId, setReceivingBatchId] = useState<string | null>(null);
  const [disposingBatch, setDisposingBatch] = useState<InventoryBatch | null>(null);
  const [disposeReason, setDisposeReason] = useState('');

  const [formState, setFormState] = useState({
    branchId: managerBranchId,
    productId: '',
    batchCode: '',
    quantity: 20,
    manufacturedAt: '',
    expiresAt: '',
  });

  // Fetch branches for Admin filter, branch badge & modal branch selector
  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches', locale],
    queryFn: () => branchesApi.getBranches(locale),
  });

  const matchedManagerBranch = managerBranchId
    ? branches.find((b) => b.id === managerBranchId)
    : undefined;
  const resolvedBranchName =
    branchName ||
    (user?.branch ? getLocalizedBranchName(user.branch, locale) : null) ||
    (matchedManagerBranch ? getLocalizedBranchName(matchedManagerBranch, locale) : null);

  // Fetch catalog products for Batch creation dropdown
  const { data: productsRes } = useQuery({
    queryKey: ['portal-products-select', locale],
    queryFn: () => productsApi.getAll({ limit: 100, lang: locale }),
  });
  const products: Product[] = productsRes?.data || [];

  const effectiveQueryBranchId = isManagerRole
    ? managerBranchId || undefined
    : selectedBranchId || undefined;

  // Fetch FEFO batches (includeExpired=true so EXPIRED & DISPOSED batches appear for staff review)
  const {
    data: batchesRes,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: [
      'inventory-batches',
      isManagerRole ? 'MANAGER' : 'ADMIN',
      effectiveQueryBranchId || 'ALL',
      quickTab,
      debouncedSearch,
      page,
      pageSize,
    ],
    queryFn: () =>
      inventoryApi.getBatchesPaged({
        branchId: effectiveQueryBranchId,
        status:
          quickTab === 'IN_TRANSIT' ||
          quickTab === 'AVAILABLE' ||
          quickTab === 'EXPIRED' ||
          quickTab === 'DISPOSED'
            ? quickTab
            : undefined,
        nearExpiryOnly: quickTab === 'NEAR_EXPIRY' ? true : undefined,
        lowStockOnly: quickTab === 'LOW_STOCK' ? true : undefined,
        search: debouncedSearch || undefined,
        page,
        limit: pageSize,
      }),
    placeholderData: (prev) => prev,
  });
  const batches = batchesRes?.data ?? [];
  const batchesMeta = batchesRes?.meta;

  // Fetch Inventory Alerts (expiringBatches, expiredBatches awaiting disposal, lowStockProducts)
  const { data: alertsData } = useQuery<InventoryAlertsResponse>({
    queryKey: ['inventory-alerts', effectiveQueryBranchId || 'ALL'],
    queryFn: () => inventoryApi.getAlerts(effectiveQueryBranchId),
    enabled: Boolean(user),
  });

  useRealtimeEvent(
    [
      REALTIME_EVENTS.INVENTORY_UPDATED,
      REALTIME_EVENTS.PRODUCT_UPDATED,
      REALTIME_EVENTS.BRANCH_UPDATED,
    ],
    () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-alerts'] });
      queryClient.invalidateQueries({ queryKey: ['portal-products-select'] });
      queryClient.invalidateQueries({ queryKey: ['branches'] });
    },
    { enabled: Boolean(user) }
  );

  // Server trả đúng thứ tự FEFO (EXPIRED -> IN_TRANSIT -> AVAILABLE -> DISPOSED)
  const sortedBatches = batches;

  const summaryCounts = batchesMeta?.summary ?? {
    total: 0,
    inTransit: 0,
    available: 0,
    expired: 0,
    disposed: 0,
    nearExpiry: 0,
    urgent: 0,
    lowStock: 0,
  };

  const expiredAlertCount = alertsData?.expiredBatches?.length ?? summaryCounts.expired;

  const filteredBatches = sortedBatches;
  const paginatedBatches = sortedBatches;
  const safePage = batchesMeta?.page ?? page;

  const receiveBatchMutation = useMutation({
    mutationFn: (batchId: string) => inventoryApi.receiveBatch(batchId),
    onMutate: (batchId) => {
      setReceivingBatchId(batchId);
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      queryClient.invalidateQueries({ queryKey: ['portal-shell-batches'] });
      queryClient.invalidateQueries({ queryKey: ['checkout-availability'] });
      queryClient.invalidateQueries({ queryKey: ['product-branch-availability'] });
      queryClient.invalidateQueries({ queryKey: ['cart-branch-availability'] });
      queryClient.invalidateQueries({ queryKey: ['order-drawer-branch-stock'] });
      toast.success(
        `${t.portalFlow.receiveSuccessToastPrefix} ${updated.batchCode} ${t.portalFlow.receiveSuccessToastSuffix}`
      );
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, t.portalFlow.receiveErrorToast));
    },
    onSettled: () => {
      setReceivingBatchId(null);
    },
  });

  const disposeBatchMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      inventoryApi.disposeBatch(id, reason),
    onSuccess: (updated) => {
      setDisposingBatch(null);
      setDisposeReason('');
      queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-alerts'] });
      queryClient.invalidateQueries({ queryKey: ['portal-shell-batches'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview-analytics'] });
      queryClient.invalidateQueries({ queryKey: ['branch-overview-analytics'] });
      toast.success(
        `${t.portalFlow.disposeSuccessToastPrefix} ${updated.batchCode} ${t.portalFlow.disposeSuccessToastSuffix}`
      );
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, t.portalFlow.disposeErrorToast));
    },
  });

  const handleDisposeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disposingBatch) return;
    if (!disposeReason.trim()) {
      toast.error(t.portalFlow.disposeReasonRequired);
      return;
    }
    disposeBatchMutation.mutate({
      id: disposingBatch.id,
      reason: disposeReason.trim(),
    });
  };

  const createBatchMutation = useMutation({
    mutationFn: (payload: CreateInventoryBatchInput) => inventoryApi.createBatch(payload),
    onSuccess: (created) => {
      setIsModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      queryClient.invalidateQueries({ queryKey: ['portal-shell-batches'] });
      queryClient.invalidateQueries({ queryKey: ['checkout-availability'] });
      toast.success(
        locale === 'en'
          ? `Imported batch ${created.batchCode} successfully!`
          : `Đã nhập lô hàng mới ${created.batchCode} thành công!`
      );
    },
    onError: (err: unknown) => {
      const msg =
        getApiErrorMessage(err, "") ||
        (locale === 'en' ? 'Failed to create inventory batch' : 'Không thể nhập lô hàng mới');
      toast.error(Array.isArray(msg) ? msg.join(', ') : msg);
    },
  });

  useTrackGlobalLoading(
    receiveBatchMutation.isPending ||
      disposeBatchMutation.isPending ||
      createBatchMutation.isPending
  );

  const openCreateModal = () => {
    const now = new Date();
    const defaultProduct = products[0];
    const shelfDays =
      defaultProduct?.storageType === 'FROZEN'
        ? defaultProduct?.shelfLifeFrozenDays || 30
        : defaultProduct?.shelfLifeChilledDays || 3;
    const exp = new Date(now.getTime() + shelfDays * 24 * 60 * 60 * 1000);

    setFormState({
      branchId: selectedBranchId || defaultBranchId || branches[0]?.id || '',
      productId: defaultProduct?.id || '',
      batchCode: `BATCH-${Date.now().toString().slice(-6)}`,
      quantity: 25,
      manufacturedAt: toDatetimeLocalValue(now),
      expiresAt: toDatetimeLocalValue(exp),
    });
    setIsModalOpen(true);
  };

  const handleProductChange = (prodId: string) => {
    const prod = products.find((p) => p.id === prodId);
    const mfgDate = formState.manufacturedAt ? new Date(formState.manufacturedAt) : new Date();
    const shelfDays =
      prod?.storageType === 'FROZEN'
        ? prod?.shelfLifeFrozenDays || 30
        : prod?.shelfLifeChilledDays || 3;
    const expDate = new Date(mfgDate.getTime() + shelfDays * 24 * 60 * 60 * 1000);

    setFormState((prev) => ({
      ...prev,
      productId: prodId,
      expiresAt: toDatetimeLocalValue(expDate),
    }));
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.productId) {
      toast.error(locale === 'en' ? 'Please select a product' : 'Vui lòng chọn sản phẩm');
      return;
    }
    if (!isManagerRole && !formState.branchId && !branches[0]?.id) {
      toast.error(locale === 'en' ? 'Please select a branch' : 'Vui lòng chọn chi nhánh nhận lô');
      return;
    }
    const targetBranchId = isManagerRole
      ? managerBranchId
      : formState.branchId || branches[0]?.id || '';
    const payload: CreateInventoryBatchInput = {
      productId: formState.productId,
      batchCode: formState.batchCode.trim().toUpperCase(),
      quantity: Number(formState.quantity),
      manufacturedAt: new Date(formState.manufacturedAt).toISOString(),
      expiresAt: new Date(formState.expiresAt).toISOString(),
      ...(targetBranchId ? { branchId: targetBranchId } : {}),
    };
    createBatchMutation.mutate(payload);
  };

  const handleRefresh = async () => {
    const res = await refetch();
    if (res.isError) {
      toast.error(
        locale === 'en' ? 'Failed to refresh FEFO batches' : 'Không thể làm mới danh sách lô FEFO'
      );
    } else {
      toast.success(
        locale === 'en' ? 'FEFO inventory refreshed' : 'Đã cập nhật dữ liệu kho lô FEFO'
      );
    }
  };

  const hasAnyAlert =
    expiredAlertCount > 0 || summaryCounts.nearExpiry > 0 || summaryCounts.inTransit > 0;

  return (
    <>
      <AdminListShell
        header={
          <PortalPageHeader
            compact
            badge={locale === 'en' ? 'FEFO Cold-Chain Stock Control' : 'Kiểm Soát Hạn Sử Dụng FEFO'}
            badgeExtra={
              isManagerRole && resolvedBranchName ? (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 text-stone-700 border border-stone-200">
                  {t.portalFlow.managerBranchBadge}: {resolvedBranchName}
                </span>
              ) : undefined
            }
            title={
              !isManagerRole
                ? locale === 'en'
                  ? 'All-Branch FEFO Batch Inventory'
                  : 'Quản Lý Kho Lô Hàng FEFO Toàn Hệ Thống'
                : locale === 'en'
                ? `Branch FEFO Inventory${resolvedBranchName ? ` — ${resolvedBranchName}` : ''}`
                : `Kho Lô Hàng FEFO${resolvedBranchName ? ` — ${resolvedBranchName}` : ''}`
            }
            description={
              locale === 'en'
                ? 'Confirm IN_TRANSIT batch arrivals to publish AVAILABLE stock; FEFO priority: Red (≤ 24h), Yellow (≤ 48h), Green (> 48h).'
                : 'Xác nhận nhận các lô đang vận chuyển (IN_TRANSIT) để mở bán (AVAILABLE); ưu tiên FEFO: Đỏ (≤ 24h), Vàng (≤ 48h), Xanh (> 48h).'
            }
            icon={<Boxes className="w-6 h-6" />}
            actionLabel={locale === 'en' ? 'Import New Batch' : 'Nhập lô hàng mới'}
            actionIcon={<Plus className="w-4 h-4" />}
            onAction={openCreateModal}
            rightSlot={
              <>
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={isFetching}
                  className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white hover:bg-stone-50 border border-stone-200 text-[#231812] text-xs font-bold transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-[#F37021]' : ''}`} />
                  <span>{locale === 'en' ? 'Refresh' : 'Làm mới'}</span>
                </button>
              </>
            }
          />
        }
        alerts={
          hasAnyAlert ? (
            <div className="flex flex-wrap items-center gap-2">
              {expiredAlertCount > 0 && (
                <div className="flex-1 min-w-[260px] bg-red-50 border border-red-300 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2.5 shadow-2xs">
                  <div className="flex items-center gap-2 min-w-0 text-xs">
                    <span className="w-7 h-7 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0">
                      <Trash2 className="w-3.5 h-3.5" />
                    </span>
                    <span className="font-bold text-red-950 truncate">
                      {t.portalFlow.expiredAlertBannerTitlePrefix} {expiredAlertCount}{' '}
                      {t.portalFlow.expiredAlertBannerTitleSuffix}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickTab('EXPIRED');
                      setPage(1);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold shrink-0 cursor-pointer transition-colors"
                  >
                    {t.portalFlow.expiredAlertFilterBtn} ({expiredAlertCount})
                  </button>
                </div>
              )}

              {summaryCounts.nearExpiry > 0 && (
                <div className="flex-1 min-w-[260px] bg-gradient-to-r from-red-50 via-amber-50 to-orange-50 border border-amber-300 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0 text-xs">
                    <span className="w-7 h-7 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5" />
                    </span>
                    <span className="font-bold text-amber-950 truncate">
                      {locale === 'en'
                        ? `${summaryCounts.nearExpiry} batch(es) expiring ≤ 48h`
                        : `${summaryCounts.nearExpiry} lô cận date (≤ 48 giờ)`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickTab('NEAR_EXPIRY');
                      setPage(1);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shrink-0 cursor-pointer transition-colors"
                  >
                    {locale === 'en' ? 'Filter' : 'Xem ngay'}
                  </button>
                </div>
              )}

              {summaryCounts.inTransit > 0 && (
                <div className="flex-1 min-w-[260px] bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0 text-xs">
                    <span className="w-7 h-7 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
                      <Truck className="w-3.5 h-3.5" />
                    </span>
                    <span className="font-bold text-sky-950 truncate">
                      {locale === 'en'
                        ? `${summaryCounts.inTransit} IN_TRANSIT awaiting receipt`
                        : `${summaryCounts.inTransit} lô đang vận chuyển chờ nhận`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickTab('IN_TRANSIT');
                      setPage(1);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold shrink-0 cursor-pointer transition-colors"
                  >
                    {t.portalFlow.filterInTransit} ({summaryCounts.inTransit})
                  </button>
                </div>
              )}
            </div>
          ) : undefined
        }
        toolbar={
          <div className="bg-white rounded-2xl p-3 sm:p-4 border border-black/5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
            <FilterPills
              value={quickTab}
              onChange={(next) => {
                setQuickTab(next);
                setPage(1);
              }}
              items={[
                {
                  id: 'ALL',
                  label: locale === 'en' ? 'All Batches' : 'Tất cả lô',
                  count: summaryCounts.total,
                },
                {
                  id: 'EXPIRED',
                  label: t.portalFlow.filterExpired,
                  count: summaryCounts.expired,
                },
                {
                  id: 'IN_TRANSIT',
                  label: t.portalFlow.filterInTransit,
                  count: summaryCounts.inTransit,
                },
                {
                  id: 'AVAILABLE',
                  label: t.portalFlow.filterAvailable,
                  count: summaryCounts.available,
                },
                {
                  id: 'DISPOSED',
                  label: t.portalFlow.filterDisposed,
                  count: summaryCounts.disposed,
                },
                {
                  id: 'NEAR_EXPIRY',
                  label: locale === 'en' ? 'Near Expiry ≤ 48h' : 'Cận date ≤ 48h',
                  count: summaryCounts.nearExpiry,
                },
                {
                  id: 'LOW_STOCK',
                  label: locale === 'en' ? 'Low Stock (≤ 15)' : 'Sắp hết (≤ 15)',
                  count: summaryCounts.lowStock,
                },
              ]}
            />

            <div className="relative w-full lg:w-72 shrink-0">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(1);
                }}
                placeholder={
                  locale === 'en'
                    ? 'Search batch code, product, SKU...'
                    : 'Tìm mã lô, tên bánh, mã SKU...'
                }
                className="h-9 sm:h-10 w-full pl-9 pr-4 rounded-xl bg-[#F8F7F4] border border-black/5 text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>
          </div>
        }
      >
        <PortalDataTable<InventoryBatch>
          fillHeight
          stickyHeader
          data={paginatedBatches}
          isLoading={isLoading}
          loadingRows={5}
          keyExtractor={(batch) => batch.id}
          errorState={
            isError ? (
              <EmptyState
                icon={<AlertTriangle className="w-6 h-6 text-red-500" />}
                title={
                  locale === 'en'
                    ? 'Unable to load inventory batches'
                    : 'Không thể tải danh sách lô hàng'
                }
                description={
                  locale === 'en'
                    ? 'Please check your connection and try again.'
                    : 'Vui lòng kiểm tra kết nối và thử lại.'
                }
                action={
                  <button
                    type="button"
                    onClick={() => refetch()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 px-4 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{locale === 'en' ? 'Retry' : 'Thử lại'}</span>
                  </button>
                }
              />
            ) : undefined
          }
          rowClassName={(batch) => {
            const isHighlighted =
              Boolean(highlightParam) &&
              (batch.batchCode.toLowerCase() === highlightParam.toLowerCase() ||
                batch.id === highlightParam);
            if (isHighlighted) {
              return 'bg-orange-50/70 ring-1 ring-inset ring-orange-300 transition-colors';
            }
            const st: BatchStatus = batch.status ?? 'AVAILABLE';
            if (st === 'EXPIRED') {
              return 'bg-red-50/35 hover:bg-red-50/55 transition-colors';
            }
            if (st === 'DISPOSED') {
              return 'bg-stone-50/50 hover:bg-stone-100/50 text-stone-500 transition-colors';
            }
            if (st === 'IN_TRANSIT') {
              return 'hover:bg-sky-50/40 transition-colors';
            }
            return `transition-colors ${getBatchFefoRisk(batch.expiresAt, locale).rowClass}`;
          }}
          emptyState={
            <EmptyState
              icon={<Boxes className="w-6 h-6" />}
              title={
                locale === 'en'
                  ? 'No FEFO batches match this filter'
                  : 'Không có lô hàng nào khớp bộ lọc'
              }
              description={
                locale === 'en'
                  ? 'Try changing the status filter or importing a new batch.'
                  : 'Hãy thử đổi bộ lọc trạng thái hoặc bấm Nhập lô hàng mới.'
              }
            />
          }
          columns={[
            {
              key: 'batchCode',
              header: locale === 'en' ? 'Batch Code' : 'Mã Lô',
              className: 'font-mono text-xs font-bold text-[#231812] whitespace-nowrap',
              render: (batch) => batch.batchCode,
            },
            {
              key: 'product',
              header: locale === 'en' ? 'Product' : 'Sản Phẩm',
              render: (batch) => {
                const storageBadge = batch.product?.storageType
                  ? getStorageBadge(batch.product.storageType, locale)
                  : null;
                return (
                  <div className="space-y-1">
                    <span className="font-bold text-[#231812] block">
                      {batch.product
                        ? getLocalizedProductName(batch.product, locale)
                        : batch.productId}
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      {batch.product?.sku && (
                        <span className="font-mono text-[10px] text-stone-500">
                          {batch.product.sku}
                        </span>
                      )}
                      {storageBadge && (
                        <span
                          className={`inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full border ${storageBadge.className}`}
                        >
                          {storageBadge.shortLabel}
                        </span>
                      )}
                    </div>
                  </div>
                );
              },
            },
            ...(!isManagerRole
              ? [
                  {
                    key: 'branch',
                    header: locale === 'en' ? 'Branch' : 'Chi Nhánh',
                    className: 'text-xs whitespace-nowrap',
                    render: (batch: InventoryBatch) => (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#231812]">
                        <Store className="w-3.5 h-3.5 text-[#F37021]" />
                        {batch.branch
                          ? getLocalizedBranchName(batch.branch, locale)
                          : batch.branchId}
                      </span>
                    ),
                  } satisfies DataTableColumn<InventoryBatch>,
                ]
              : []),
            {
              key: 'quantity',
              header: locale === 'en' ? 'Remaining Qty' : 'Tồn Kho',
              headerClassName: 'text-center',
              className: 'text-center whitespace-nowrap',
              render: (batch) => (
                <span
                  className={`font-bold text-sm tabular-nums px-2.5 py-1 rounded-lg ${
                    batch.status === 'DISPOSED'
                      ? 'bg-stone-200/70 text-stone-500 line-through'
                      : batch.status === 'EXPIRED'
                      ? 'bg-red-100 text-red-800'
                      : batch.quantity <= 15
                      ? 'bg-amber-100 text-amber-900'
                      : 'text-[#231812]'
                  }`}
                >
                  {batch.quantity}
                </span>
              ),
            },
            {
              key: 'status',
              header: t.portalFlow.batchStatusCol,
              className: 'whitespace-nowrap',
              render: (batch) => {
                const st: BatchStatus = batch.status ?? 'AVAILABLE';
                if (st === 'IN_TRANSIT') {
                  return (
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${BATCH_STATUS_STYLES.IN_TRANSIT}`}>
                      {t.portalFlow.statusInTransit}
                    </span>
                  );
                }
                if (st === 'AVAILABLE') {
                  return (
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${BATCH_STATUS_STYLES.AVAILABLE}`}>
                      {t.portalFlow.statusAvailable}
                    </span>
                  );
                }
                if (st === 'DISPOSED') {
                  return (
                    <div className="space-y-1">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${BATCH_STATUS_STYLES.DISPOSED}`}>
                        {t.portalFlow.statusDisposed}
                      </span>
                      {batch.disposalReason && (
                        <p className="text-[11px] text-stone-500 max-w-[200px] whitespace-normal leading-snug">
                          {t.portalFlow.disposedReasonPrefix} {batch.disposalReason}
                        </p>
                      )}
                    </div>
                  );
                }
                return (
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${BATCH_STATUS_STYLES.EXPIRED}`}>
                    {t.portalFlow.statusExpired}
                  </span>
                );
              },
            },
            {
              key: 'dates',
              header: locale === 'en' ? 'Dates / Expiry' : 'Ngày SX / Hạn Dùng',
              className: 'text-xs whitespace-nowrap',
              render: (batch) => {
                const risk = getBatchFefoRisk(batch.expiresAt, locale);
                return (
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#231812]">
                      HSD: {formatDateTime(batch.expiresAt, locale)}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {batch.status === 'DISPOSED' && batch.disposedAt
                        ? `${t.portalFlow.disposedAtPrefix} ${formatDateTime(batch.disposedAt, locale)}`
                        : `NSX: ${formatDateTime(batch.manufacturedAt, locale)} • ${risk.countdown}`}
                    </p>
                  </div>
                );
              },
            },
            {
              key: 'action',
              header: locale === 'en' ? 'Action' : 'Thao Tác',
              stickyRight: true,
              headerClassName: 'text-right',
              className: 'text-right whitespace-nowrap',
              render: (batch) => {
                const st: BatchStatus = batch.status ?? 'AVAILABLE';
                const isReceiving = receivingBatchId === batch.id;
                if (st === 'IN_TRANSIT') {
                  return (
                    <div className="inline-flex items-center justify-end">
                      <IconActionButton
                        icon={
                          isReceiving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <PackageCheck className="w-3.5 h-3.5" />
                          )
                        }
                        label={
                          isReceiving
                            ? t.portalFlow.receivingBtn
                            : t.portalFlow.confirmReceiveBtn
                        }
                        tone="success"
                        disabled={isReceiving}
                        onClick={() => receiveBatchMutation.mutate(batch.id)}
                      />
                    </div>
                  );
                }
                if (st === 'EXPIRED') {
                  return (
                    <div className="inline-flex items-center justify-end">
                      <IconActionButton
                        icon={<Trash2 className="w-3.5 h-3.5" />}
                        label={t.portalFlow.disposeActionBtn}
                        tone="danger"
                        onClick={() => {
                          setDisposingBatch(batch);
                          setDisposeReason('');
                        }}
                      />
                    </div>
                  );
                }
                if (st === 'DISPOSED') {
                  return (
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${BATCH_STATUS_STYLES.DISPOSED}`}>
                      {t.portalFlow.statusDisposed}
                    </span>
                  );
                }
                const risk = getBatchFefoRisk(batch.expiresAt, locale);
                if (risk.hoursLeft <= 0) {
                  return (
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${BATCH_STATUS_STYLES.EXPIRED}`}
                      title={t.cancelledOrders.expiredPendingTransitionNote}
                    >
                      {risk.label}
                    </span>
                  );
                }
                return (
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${risk.badgeClass}`}
                  >
                    {risk.label}
                  </span>
                );
              },
            },
          ]}
          footer={
            <TablePagination
              currentPage={safePage}
              totalItems={batchesMeta?.total ?? filteredBatches.length}
              pageSize={pageSize}
              totalPagesOverride={batchesMeta?.totalPages}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              itemLabel={locale === 'en' ? 'batches' : 'lô'}
            />
          }
        />
      </AdminListShell>

      {/* Import New Batch Modal */}
      <PortalDialog
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        title={locale === 'en' ? 'Import New FEFO Batch' : 'Nhập Lô Hàng Mới'}
        maxWidth="lg"
        formId="import-batch-form"
        isPending={createBatchMutation.isPending}
        submitLabel={locale === 'en' ? 'Confirm Import' : 'Xác nhận nhập lô'}
      >
        <form
          id="import-batch-form"
          onSubmit={handleCreateSubmit}
          className="space-y-4 text-xs sm:text-sm"
        >
          {!isManagerRole && (
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
                {locale === 'en' ? 'Target Branch *' : 'Chi nhánh nhận lô *'}
              </label>
              <BranchSelect
                ariaLabel="Select target branch"
                value={formState.branchId}
                onValueChange={(val) => setFormState({ ...formState, branchId: val })}
                branches={branches}
                showCity
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
              {locale === 'en' ? 'Product *' : 'Sản phẩm *'}
            </label>
            <Select value={formState.productId} onValueChange={handleProductChange}>
              <SelectTrigger aria-label="Select product">
                <SelectValue
                  placeholder={locale === 'en' ? '-- Select product --' : '-- Chọn sản phẩm --'}
                />
              </SelectTrigger>
              <SelectContent>
                {products.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    [{p.sku}] {getLocalizedProductName(p, locale)} ({p.storageType})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Batch Code *' : 'Mã lô hàng *'}
              </label>
              <input
                type="text"
                required
                value={formState.batchCode}
                onChange={(e) => setFormState({ ...formState, batchCode: e.target.value })}
                placeholder="BATCH-Q7-001"
                className="h-10 w-full px-3 rounded-xl border border-stone-300 font-mono text-xs uppercase focus:outline-none focus:border-[#F37021]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Quantity *' : 'Số lượng nhập *'}
              </label>
              <input
                type="number"
                required
                min={1}
                value={formState.quantity}
                onChange={(e) =>
                  setFormState({ ...formState, quantity: Number(e.target.value) })
                }
                className="h-10 w-full px-3 rounded-xl border border-stone-300 font-semibold focus:outline-none focus:border-[#F37021]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Manufactured At *' : 'Ngày sản xuất *'}
              </label>
              <input
                type="datetime-local"
                required
                value={formState.manufacturedAt}
                onChange={(e) =>
                  setFormState({ ...formState, manufacturedAt: e.target.value })
                }
                className="h-10 w-full px-3 rounded-xl border border-stone-300 text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Expires At *' : 'Hạn sử dụng *'}
              </label>
              <input
                type="datetime-local"
                required
                value={formState.expiresAt}
                onChange={(e) => setFormState({ ...formState, expiresAt: e.target.value })}
                className="h-10 w-full px-3 rounded-xl border border-stone-300 text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>
          </div>
        </form>
      </PortalDialog>

      {/* Dispose Expired Batch Modal (EXPIRED -> DISPOSED) */}
      <PortalDialog
        open={Boolean(disposingBatch)}
        onOpenChange={(open) => {
          if (!open) {
            setDisposingBatch(null);
            setDisposeReason('');
          }
        }}
        title={t.portalFlow.disposeModalTitle}
        description={t.portalFlow.disposeModalDesc}
        maxWidth="md"
        formId="dispose-batch-form"
        isPending={disposeBatchMutation.isPending}
        submitLabel={t.portalFlow.disposeConfirmBtn}
        submitVariant="danger"
      >
        {disposingBatch && (
          <form id="dispose-batch-form" onSubmit={handleDisposeSubmit} className="space-y-4 text-xs sm:text-sm">
            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-stone-500">{locale === 'en' ? 'Batch Code' : 'Mã lô'}</dt>
                <dd className="font-mono font-bold text-[#231812]">{disposingBatch.batchCode}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-stone-500">{locale === 'en' ? 'Product' : 'Sản phẩm'}</dt>
                <dd className="font-semibold text-[#231812] text-right">
                  {disposingBatch.product
                    ? getLocalizedProductName(disposingBatch.product, locale)
                    : disposingBatch.productId}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-stone-500">{locale === 'en' ? 'Remaining Qty' : 'Số lượng hủy'}</dt>
                <dd className="font-bold text-red-700 tabular-nums">
                  {disposingBatch.quantity} {t.stockControl.availableSuffix}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-stone-500">{locale === 'en' ? 'Expired at' : 'Hết hạn lúc'}</dt>
                <dd className="font-mono text-stone-700">{formatDateTime(disposingBatch.expiresAt, locale)}</dd>
              </div>
            </dl>

            <Separator />

            <div className="space-y-1.5">
              <label
                htmlFor="dispose-reason-input"
                className="block text-xs font-semibold text-stone-700"
              >
                {t.portalFlow.disposeReasonLabel}
              </label>
              <textarea
                id="dispose-reason-input"
                required
                rows={3}
                value={disposeReason}
                onChange={(e) => setDisposeReason(e.target.value)}
                placeholder={t.portalFlow.disposeReasonPlaceholder}
                className="w-full p-3 rounded-xl border border-stone-200 bg-white text-sm text-[#231812] focus:outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/20 transition-colors"
              />
            </div>
          </form>
        )}
      </PortalDialog>
    </>
  );
}
