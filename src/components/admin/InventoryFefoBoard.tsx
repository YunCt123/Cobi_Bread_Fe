'use client';

import { formatDateTime } from '@/utils/format';
import { getApiErrorMessage } from '@/utils/error';
import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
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
  PortalPageHeader,
  PortalModal,
  PortalDataTable,
  BranchSelect,
  EmptyState,
  type DataTableColumn,
} from '@/components/common';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { branchesApi, inventoryApi, productsApi } from '@/services';
import { useAuthStore } from '@/stores/auth.store';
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
      rowClass: 'bg-red-50/70 hover:bg-red-50 border-l-4 border-l-red-500',
      badgeClass: 'bg-red-100 text-red-800 border-red-300',
    };
  }

  if (diffHours <= 24) {
    const hrs = Math.max(1, Math.round(diffHours));
    return {
      level: 'URGENT',
      hoursLeft: diffHours,
      label: locale === 'en' ? 'Urgent (≤ 24h)' : 'Đỏ: Khẩn ≤ 24h',
      countdown: locale === 'en' ? `${hrs}h left` : `Còn ~${hrs} giờ`,
      rowClass: 'bg-red-50/60 hover:bg-red-50 border-l-4 border-l-red-500',
      badgeClass: 'bg-red-100 text-red-800 border-red-300',
    };
  }

  if (diffHours <= 48) {
    const hrs = Math.round(diffHours);
    return {
      level: 'WARNING',
      hoursLeft: diffHours,
      label: locale === 'en' ? 'Near Expiry (≤ 48h)' : 'Vàng: Cận date ≤ 2 ngày',
      countdown: locale === 'en' ? `${hrs}h left` : `Còn ~${hrs} giờ`,
      rowClass: 'bg-amber-50/60 hover:bg-amber-50 border-l-4 border-l-amber-400',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    };
  }

  const days = Math.floor(diffHours / 24);
  return {
    level: 'HEALTHY',
    hoursLeft: diffHours,
    label: locale === 'en' ? 'Good (> 48h)' : 'Xanh: Còn hạn tốt',
    countdown: locale === 'en' ? `${days}d left` : `Còn ${days} ngày`,
    rowClass: 'bg-emerald-50/25 hover:bg-emerald-50/50 border-l-4 border-l-emerald-500',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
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
  const { user } = useAuthStore();
  const { t, locale } = useTranslation();

  const isManagerRole = mode === 'MANAGER' || user?.role === 'BRANCH_MANAGER';
  const managerBranchId = defaultBranchId || user?.branchId || '';

  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [quickTab, setQuickTab] = useState<QuickTab>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;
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

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim().toLowerCase());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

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
    data: batches = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery<InventoryBatch[]>({
    queryKey: ['inventory-batches', isManagerRole ? 'MANAGER' : 'ADMIN', effectiveQueryBranchId || 'ALL'],
    queryFn: () =>
      inventoryApi.getBatches({
        branchId: effectiveQueryBranchId,
        includeExpired: true,
      }),
  });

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

  // Sort FEFO: EXPIRED (needs disposal) -> IN_TRANSIT -> AVAILABLE (soonest expiry) -> DISPOSED
  const sortedBatches = useMemo(() => {
    const priority = (st?: BatchStatus) => {
      if (st === 'EXPIRED') return 0;
      if (st === 'IN_TRANSIT') return 1;
      if (st === 'AVAILABLE' || !st) return 2;
      return 3; // DISPOSED
    };
    return [...batches].sort((a, b) => {
      const pDiff = priority(a.status) - priority(b.status);
      if (pDiff !== 0) return pDiff;
      return new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
    });
  }, [batches]);

  const summaryCounts = useMemo(() => {
    let inTransit = 0;
    let available = 0;
    let expired = 0;
    let disposed = 0;
    let nearExpiry = 0;
    let urgent = 0;
    let lowStock = 0;
    sortedBatches.forEach((b) => {
      const st: BatchStatus = b.status ?? 'AVAILABLE';
      if (st === 'IN_TRANSIT') {
        inTransit += 1;
        return;
      }
      if (st === 'EXPIRED') {
        expired += 1;
        return;
      }
      if (st === 'DISPOSED') {
        disposed += 1;
        return;
      }
      available += 1;
      const r = getBatchFefoRisk(b.expiresAt, locale);
      if (r.level === 'URGENT') urgent += 1;
      if (r.level === 'URGENT' || r.level === 'WARNING') nearExpiry += 1;
      if (b.quantity <= 15) lowStock += 1;
    });
    return {
      total: sortedBatches.length,
      inTransit,
      available,
      expired,
      disposed,
      nearExpiry,
      urgent,
      lowStock,
    };
  }, [sortedBatches, locale]);

  const expiredAlertCount = alertsData?.expiredBatches?.length ?? summaryCounts.expired;

  const filteredBatches = useMemo(() => {
    return sortedBatches.filter((b) => {
      const status: BatchStatus = b.status ?? 'AVAILABLE';
      const r = getBatchFefoRisk(b.expiresAt, locale);
      if (quickTab === 'IN_TRANSIT' && status !== 'IN_TRANSIT') return false;
      if (quickTab === 'AVAILABLE' && status !== 'AVAILABLE') return false;
      if (quickTab === 'EXPIRED' && status !== 'EXPIRED') return false;
      if (quickTab === 'DISPOSED' && status !== 'DISPOSED') return false;
      if (quickTab === 'NEAR_EXPIRY' && (status !== 'AVAILABLE' || r.level === 'HEALTHY')) return false;
      if (quickTab === 'LOW_STOCK' && (status !== 'AVAILABLE' || b.quantity > 15)) return false;

      if (!debouncedSearch) return true;
      const target = `${b.batchCode} ${b.product?.name || ''} ${b.product?.nameEn || ''} ${
        b.product?.sku || ''
      } ${b.disposalReason || ''}`.toLowerCase();
      return target.includes(debouncedSearch);
    });
  }, [sortedBatches, quickTab, debouncedSearch, locale]);

  const totalPages = Math.max(1, Math.ceil(filteredBatches.length / pageSize));
  const paginatedBatches = filteredBatches.slice((page - 1) * pageSize, page * pageSize);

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

  return (
    <div className="space-y-6">
      <PortalPageHeader
        badge={locale === 'en' ? 'FEFO Cold-Chain Stock Control' : 'Kiểm Soát Hạn Sử Dụng FEFO'}
        badgeExtra={
          isManagerRole && resolvedBranchName ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-[#B45309] border border-orange-200">
              <Store className="w-3 h-3 text-[#F37021]" />
              <span>
                {t.portalFlow.managerBranchBadge}: {resolvedBranchName}
              </span>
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
            {!isManagerRole && (
              <BranchSelect
                className="w-60"
                triggerClassName="bg-[#F8F7F4]"
                ariaLabel="Filter batches by branch"
                value={selectedBranchId || 'ALL'}
                onValueChange={(val) => {
                  setSelectedBranchId(val === 'ALL' ? '' : val);
                  setPage(1);
                }}
                branches={branches}
                showCity
                allLabel={locale === 'en' ? 'All 5 Cobi Bread Branches' : 'Tất cả 5 chi nhánh'}
              />
            )}

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isFetching}
              className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-[#F37021]' : ''}`} />
              <span>{locale === 'en' ? 'Refresh' : 'Làm mới'}</span>
            </button>
          </>
        }
      />

      {/* Prominent EXPIRED Batches Awaiting Disposal Alert Banner (from GET /inventory/alerts) */}
      {expiredAlertCount > 0 && (
        <div className="bg-red-50 border-2 border-red-300 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="text-xs space-y-0.5">
              <p className="font-extrabold text-red-950 text-sm">
                {t.portalFlow.expiredAlertBannerTitlePrefix} {expiredAlertCount}{' '}
                {t.portalFlow.expiredAlertBannerTitleSuffix}
              </p>
              <p className="text-red-800">{t.portalFlow.expiredAlertBannerDesc}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setQuickTab('EXPIRED');
              setPage(1);
            }}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0 self-start sm:self-center cursor-pointer transition-colors"
          >
            {t.portalFlow.expiredAlertFilterBtn} ({expiredAlertCount})
          </button>
        </div>
      )}

      {/* Prominent FEFO Warning Banner */}
      {summaryCounts.nearExpiry > 0 && (
        <div className="bg-gradient-to-r from-red-50 via-amber-50 to-orange-50 border border-red-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-red-950 text-sm">
                {locale === 'en'
                  ? `FEFO Attention Required: ${summaryCounts.nearExpiry} batch(es) expiring within 48 hours!`
                  : `Cảnh Báo Kho FEFO: Có ${summaryCounts.nearExpiry} lô bánh cận date (≤ 48 giờ) cần ưu tiên xuất trước!`}
              </p>
              <p className="text-red-800">
                {locale === 'en'
                  ? `${summaryCounts.urgent} urgent/expired (≤ 24h) • ${summaryCounts.lowStock} low-stock batch(es) (≤ 15 units).`
                  : `Trong đó ${summaryCounts.urgent} lô mức Đỏ (≤ 24h hoặc hết hạn) và ${summaryCounts.lowStock} lô sắp hết hàng (≤ 15 cái).`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setQuickTab('NEAR_EXPIRY');
              setPage(1);
            }}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0 cursor-pointer self-start sm:self-center"
          >
            {locale === 'en' ? 'Filter Near-Expiry' : 'Xem ngay lô cận date'}
          </button>
        </div>
      )}

      {/* IN_TRANSIT Incoming Stock Notice Banner */}
      {summaryCounts.inTransit > 0 && (
        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-sky-950 text-sm">
                {locale === 'en'
                  ? `${summaryCounts.inTransit} batch(es) currently IN_TRANSIT awaiting branch receipt confirmation`
                  : `Có ${summaryCounts.inTransit} lô hàng đang vận chuyển (IN_TRANSIT) chờ chi nhánh xác nhận đã nhận`}
              </p>
              <p className="text-sky-800">{t.portalFlow.inTransitHint}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setQuickTab('IN_TRANSIT');
              setPage(1);
            }}
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shrink-0 cursor-pointer self-start sm:self-center"
          >
            {t.portalFlow.filterInTransit} ({summaryCounts.inTransit})
          </button>
        </div>
      )}

      {/* Quick Filter Bar (4 Batch Statuses + FEFO Risk Filters) + Search */}
      <div className="bg-white rounded-2xl p-4 border border-black/5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {[
            {
              id: 'ALL' as const,
              label: locale === 'en' ? 'All Batches' : 'Tất cả lô',
              count: summaryCounts.total,
              icon: <Boxes className="w-3.5 h-3.5" />,
              alertBadge: false,
            },
            {
              id: 'EXPIRED' as const,
              label: t.portalFlow.filterExpired,
              count: summaryCounts.expired,
              icon: <AlertCircle className="w-3.5 h-3.5" />,
              alertBadge: summaryCounts.expired > 0,
            },
            {
              id: 'IN_TRANSIT' as const,
              label: t.portalFlow.filterInTransit,
              count: summaryCounts.inTransit,
              icon: <Truck className="w-3.5 h-3.5" />,
              alertBadge: false,
            },
            {
              id: 'AVAILABLE' as const,
              label: t.portalFlow.filterAvailable,
              count: summaryCounts.available,
              icon: <CheckCircle2 className="w-3.5 h-3.5" />,
              alertBadge: false,
            },
            {
              id: 'DISPOSED' as const,
              label: t.portalFlow.filterDisposed,
              count: summaryCounts.disposed,
              icon: <Trash2 className="w-3.5 h-3.5" />,
              alertBadge: false,
            },
            {
              id: 'NEAR_EXPIRY' as const,
              label: locale === 'en' ? 'Near Expiry ≤ 48h' : 'Cận date ≤ 48h',
              count: summaryCounts.nearExpiry,
              icon: <AlertTriangle className="w-3.5 h-3.5" />,
              alertBadge: false,
            },
            {
              id: 'LOW_STOCK' as const,
              label: locale === 'en' ? 'Low Stock (≤ 15)' : 'Sắp hết (≤ 15)',
              count: summaryCounts.lowStock,
              icon: <PackageMinus className="w-3.5 h-3.5" />,
              alertBadge: false,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setQuickTab(tab.id);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                quickTab === tab.id
                  ? 'bg-[#231812] text-white'
                  : tab.alertBadge
                  ? 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                  : 'bg-[#F8F7F4] text-stone-600 hover:text-[#231812]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                  quickTab === tab.id
                    ? 'bg-[#F37021] text-white'
                    : tab.alertBadge
                    ? 'bg-red-600 text-white'
                    : 'bg-stone-200/80 text-stone-700'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={
              locale === 'en'
                ? 'Search batch code, product, SKU...'
                : 'Tìm mã lô, tên bánh, mã SKU...'
            }
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#F8F7F4] border border-black/5 text-xs focus:outline-none focus:border-[#F37021]"
          />
        </div>
      </div>

      {/* Batches PortalDataTable */}
      {isError ? (
        <div className="bg-white rounded-2xl border border-red-200 p-10 text-center text-xs text-red-600">
          {locale === 'en'
            ? 'Failed to fetch batches from /inventory/batches.'
            : 'Không thể tải danh sách lô hàng từ /inventory/batches.'}
        </div>
      ) : (
        <PortalDataTable<InventoryBatch>
          data={paginatedBatches}
          isLoading={isLoading}
          loadingRows={5}
          keyExtractor={(batch) => batch.id}
          rowClassName={(batch) => {
            const st: BatchStatus = batch.status ?? 'AVAILABLE';
            if (st === 'EXPIRED') {
              return 'bg-red-50/80 hover:bg-red-50 border-l-4 border-l-red-600 transition-colors';
            }
            if (st === 'DISPOSED') {
              return 'bg-stone-50/80 hover:bg-stone-100/70 border-l-4 border-l-stone-400 text-stone-500 transition-colors';
            }
            if (st === 'IN_TRANSIT') {
              return 'bg-sky-50/50 hover:bg-sky-50 border-l-4 border-l-sky-500 transition-colors';
            }
            return `transition-colors ${getBatchFefoRisk(batch.expiresAt, locale).rowClass}`;
          }}
          emptyState={
            <div className="bg-white rounded-2xl border border-black/5 shadow-2xs p-8">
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
            </div>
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
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${storageBadge.className}`}
                        >
                          {storageBadge.icon}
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
                  className={`font-black text-sm tabular-nums px-2.5 py-1 rounded-lg ${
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
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border bg-sky-100 text-sky-800 border-sky-300 text-[11px] font-bold">
                      <Truck className="w-3.5 h-3.5" />
                      <span>{t.portalFlow.statusInTransit}</span>
                    </span>
                  );
                }
                if (st === 'AVAILABLE') {
                  return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border bg-emerald-50 text-emerald-800 border-emerald-200 text-[11px] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{t.portalFlow.statusAvailable}</span>
                    </span>
                  );
                }
                if (st === 'DISPOSED') {
                  return (
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border bg-stone-200/80 text-stone-700 border-stone-300 text-[11px] font-bold">
                        <Trash2 className="w-3.5 h-3.5 text-stone-500" />
                        <span>{t.portalFlow.statusDisposed}</span>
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
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border bg-red-100 text-red-800 border-red-300 text-[11px] font-bold">
                    <AlertCircle className="w-3.5 h-3.5 text-red-600" />
                    <span>{t.portalFlow.statusExpired}</span>
                  </span>
                );
              },
            },
            {
              key: 'manufacturedAt',
              header: locale === 'en' ? 'Manufactured' : 'Ngày SX',
              className: 'text-xs text-stone-600 whitespace-nowrap',
              render: (batch) => formatDateTime(batch.manufacturedAt, locale),
            },
            {
              key: 'expiresAt',
              header: locale === 'en' ? 'Expires At' : 'Hạn Sử Dụng',
              className: 'text-xs font-semibold text-[#231812] whitespace-nowrap',
              render: (batch) => {
                const risk = getBatchFefoRisk(batch.expiresAt, locale);
                return (
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-stone-400" />
                      <span>{formatDateTime(batch.expiresAt, locale)}</span>
                    </div>
                    <span className="text-[11px] font-medium text-stone-500 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" />
                      {batch.status === 'DISPOSED' && batch.disposedAt
                        ? `${t.portalFlow.disposedAtPrefix} ${formatDateTime(batch.disposedAt, locale)}`
                        : risk.countdown}
                    </span>
                  </div>
                );
              },
            },
            {
              key: 'action',
              header:
                locale === 'en'
                  ? 'FEFO / Action'
                  : 'Cảnh Báo FEFO / Thao Tác',
              headerClassName: 'text-right',
              className: 'text-right whitespace-nowrap',
              render: (batch) => {
                const st: BatchStatus = batch.status ?? 'AVAILABLE';
                const isReceiving = receivingBatchId === batch.id;
                if (st === 'IN_TRANSIT') {
                  return (
                    <button
                      type="button"
                      disabled={isReceiving}
                      onClick={() => receiveBatchMutation.mutate(batch.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#F37021] hover:bg-[#D95D14] disabled:opacity-60 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                    >
                      {isReceiving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <PackageCheck className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isReceiving
                          ? t.portalFlow.receivingBtn
                          : t.portalFlow.confirmReceiveBtn}
                      </span>
                    </button>
                  );
                }
                if (st === 'EXPIRED') {
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setDisposingBatch(batch);
                        setDisposeReason('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t.portalFlow.disposeActionBtn}</span>
                    </button>
                  );
                }
                if (st === 'DISPOSED') {
                  return (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border bg-stone-100 text-stone-600 border-stone-200 text-xs font-semibold">
                      <Trash2 className="w-3.5 h-3.5 text-stone-400" />
                      <span>{t.portalFlow.statusDisposed}</span>
                    </span>
                  );
                }
                const risk = getBatchFefoRisk(batch.expiresAt, locale);
                return (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${risk.badgeClass}`}
                  >
                    {risk.level === 'URGENT' ? (
                      <AlertCircle className="w-3.5 h-3.5" />
                    ) : risk.level === 'WARNING' ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>{risk.label}</span>
                  </span>
                );
              },
            },
          ]}
          footer={
            totalPages > 1 ? (
              <div className="px-5 py-3.5 border-t border-stone-100 bg-[#F8F7F4] flex items-center justify-between text-xs">
                <span className="text-stone-500">
                  {locale === 'en'
                    ? `Page ${page} of ${totalPages} (${filteredBatches.length} batches)`
                    : `Trang ${page} / ${totalPages} (${filteredBatches.length} lô hàng)`}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg bg-white border border-stone-200 font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {locale === 'en' ? 'Prev' : 'Trước'}
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-lg bg-white border border-stone-200 font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {locale === 'en' ? 'Next' : 'Sau'}
                  </button>
                </div>
              </div>
            ) : undefined
          }
        />
      )}

      {/* Import New Batch Modal */}
      <PortalModal
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        title={locale === 'en' ? 'Import New FEFO Batch' : 'Nhập Lô Hàng Mới'}
        icon={<Boxes className="w-4 h-4" />}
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
      </PortalModal>

      {/* Dispose Expired Batch Modal (EXPIRED -> DISPOSED) */}
      <PortalModal
        open={Boolean(disposingBatch)}
        onOpenChange={(open) => {
          if (!open) {
            setDisposingBatch(null);
            setDisposeReason('');
          }
        }}
        title={t.portalFlow.disposeModalTitle}
        description={t.portalFlow.disposeModalDesc}
        icon={<Trash2 className="w-4 h-4 text-red-600" />}
        maxWidth="md"
        formId="dispose-batch-form"
        isPending={disposeBatchMutation.isPending}
        submitLabel={t.portalFlow.disposeConfirmBtn}
      >
        {disposingBatch && (
          <form id="dispose-batch-form" onSubmit={handleDisposeSubmit} className="space-y-4 text-xs sm:text-sm">
            <div className="rounded-2xl bg-red-50/80 border border-red-200 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-extrabold text-red-900">
                  {disposingBatch.batchCode}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-300 text-[11px] font-bold tabular-nums">
                  {disposingBatch.quantity} {t.stockControl.availableSuffix}
                </span>
              </div>
              <p className="font-bold text-[#231812]">
                {disposingBatch.product
                  ? getLocalizedProductName(disposingBatch.product, locale)
                  : disposingBatch.productId}
              </p>
              <p className="text-[11px] text-red-800">
                {locale === 'en' ? 'Expired at:' : 'Hết hạn lúc:'}{' '}
                <strong>{formatDateTime(disposingBatch.expiresAt, locale)}</strong>
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="dispose-reason-input"
                className="block text-xs font-bold uppercase tracking-wider text-stone-700"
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
                className="w-full p-3 rounded-xl border border-stone-300 bg-[#FAF7F2] text-sm text-[#231812] focus:outline-none focus:border-red-500 focus:bg-white transition-colors"
              />
            </div>
          </form>
        )}
      </PortalModal>
    </div>
  );
}
