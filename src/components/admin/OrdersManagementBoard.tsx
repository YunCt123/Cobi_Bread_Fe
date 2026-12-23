'use client';

import { formatDateTime } from '@/utils/format';
import { getApiErrorMessage } from '@/utils/error';
import {
  formatOrderShippingFee,
  getOrderMoneyBreakdown,
} from '@/utils/orderBreakdown';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { mapOrderStatusToTabGroup } from '@/utils/portalDeepLinks';
import dynamic from 'next/dynamic';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';
import { usePayosAvailability } from '@/hooks/usePayosAvailability';
import { SEARCH_DEBOUNCE_MS, useDebounce } from '@/hooks/useDebounce';
import {
  ClipboardList,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Loader2,
  MapPin,
  Phone,
  User as UserIcon,
  Clock,
  Store,
  CreditCard,
  Search,
  Eye,
  Printer,
  X,
  Truck,
  ChefHat,
  PackageCheck,
  Boxes,
  Mail,
  Briefcase,
  ShoppingBag,
  RotateCcw,
  CopyPlus,
  Archive,
} from 'lucide-react';
import { branchesApi, inventoryApi, ordersApi, staffApi, usersApi } from '@/services';
import { useAuthStore } from '@/stores/auth.store';
import { useAdminScopeStore } from '@/stores/adminScope.store';
import { Branch, Order, OrderPackingSlip, OrderSource, OrderStatus, User } from '@/types';
const PackingSlipPrintSheet = dynamic(
  () => import('@/components/admin/PackingSlipPrintSheet').then((m) => m.PackingSlipPrintSheet),
  { ssr: false }
);
const ConfirmManualPaymentModal = dynamic(
  () =>
    import('@/components/admin/ConfirmManualPaymentModal').then(
      (m) => m.ConfirmManualPaymentModal
    ),
  { ssr: false }
);
import { sanitizeAvailableQty } from '@/utils/stock';
import { canRoleConfirmManualPayment } from '@/utils/vietQr';
import { resolveOrderSource } from '@/utils/b2bPricing';
import {
  canUserModifyOrder,
  isPosOrder,
  resolveOrderStaffName,
} from '@/utils/posPermissions';
import {
  getCancelledOrderActionsAvailability,
  getCancelledOrderErrorMessage,
  isOrderArchived,
} from '@/utils/cancelledOrderActions';
import {
  ARCHIVED_ORDER_BADGE_STYLE,
  ORDER_SOURCE_BADGE_STYLES,
  ORDER_STATUS_STYLES,
} from '@/constants/status';
import { formatVND } from '@/components/storefront/ProductCard';
import {
  AdminListShell,
  BranchSelect,
  FilterPills,
  IconActionButton,
  PortalAlertDialog,
  PortalDataTable,
  PortalPageHeader,
  TablePagination,
  EmptyState,
  type DataTableColumn,
} from '@/components/common';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  SCROLL_LOCK_ALLOW_ATTR,
  useLockBodyScroll,
} from '@/hooks/useLockBodyScroll';
import { BRAND_ASSETS } from '@/data/cobi-content';
import {
  useTranslation,
  getLocalizedProductName,
  getLocalizedBranchName,
} from '@/i18n';

interface OrdersManagementBoardProps {
  mode: 'ADMIN' | 'MANAGER' | 'STAFF';
  branchName?: string | null;
}

type OrderTabGroup =
  | 'ALL'
  | 'PENDING_GROUP'
  | 'PREPARING_GROUP'
  | 'SHIPPING_GROUP'
  | 'COMPLETED_GROUP'
  | 'CANCELLED_GROUP'
  | 'ARCHIVED_GROUP';

const STATUS_STYLE: Record<OrderStatus, string> = ORDER_STATUS_STYLES;

const TIMELINE_STEPS: OrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPING',
  'DELIVERED',
];

export default function OrdersManagementBoard({
  mode,
  branchName,
}: OrdersManagementBoardProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const { t, locale } = useTranslation();
  const { payosActive } = usePayosAvailability();

  const isStaffRole = mode === 'STAFF' || user?.role === 'STAFF';
  const isManagerRole =
    isStaffRole || mode === 'MANAGER' || user?.role === 'BRANCH_MANAGER';
  const managerBranchId = user?.branchId || undefined;

  const globalBranchId = useAdminScopeStore((s) => s.selectedBranchId);
  const searchParams = useSearchParams();
  const highlightParam = searchParams.get('highlight')?.trim() || '';
  const tabQueryParam = searchParams.get('tab')?.trim() || '';
  const statusQueryParam = searchParams.get('status')?.trim() || '';
  const sourceQueryParam = searchParams.get('source')?.trim().toUpperCase() || '';
  const initialTabFromUrl: OrderTabGroup = mapOrderStatusToTabGroup(
    tabQueryParam || statusQueryParam
  );
  const initialSourceFromUrl: 'ALL' | OrderSource =
    sourceQueryParam === 'RETAIL' ||
    sourceQueryParam === 'POS' ||
    sourceQueryParam === 'B2B'
      ? (sourceQueryParam as OrderSource)
      : 'ALL';
  const filterUrlKey = `${initialTabFromUrl}|${initialSourceFromUrl}`;
  const selectedBranchId = globalBranchId === 'ALL' ? '' : globalBranchId;
  const [selectedStaffId, setSelectedStaffId] = useState<string>('ALL');
  const [sourceDraft, setSourceDraft] = useState<{
    base: string;
    value: 'ALL' | OrderSource;
  }>({ base: filterUrlKey, value: initialSourceFromUrl });
  const selectedSource =
    sourceDraft.base === filterUrlKey ? sourceDraft.value : initialSourceFromUrl;
  const setSelectedSource = (val: 'ALL' | OrderSource) =>
    setSourceDraft({ base: filterUrlKey, value: val });
  const [tabDraft, setTabDraft] = useState<{
    base: string;
    value: OrderTabGroup;
  }>({ base: filterUrlKey, value: initialTabFromUrl });
  const activeTab =
    tabDraft.base === filterUrlKey ? tabDraft.value : initialTabFromUrl;
  const setActiveTab = (val: OrderTabGroup) =>
    setTabDraft({ base: filterUrlKey, value: val });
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

  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [cancellingPosOrder, setCancellingPosOrder] = useState<Order | null>(null);
  const [restoringOrder, setRestoringOrder] = useState<Order | null>(null);
  const [recreatingOrder, setRecreatingOrder] = useState<Order | null>(null);
  const [archivingOrder, setArchivingOrder] = useState<Order | null>(null);
  const [confirmingPaymentOrder, setConfirmingPaymentOrder] = useState<Order | null>(null);
  const [rawSelectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [dismissedHighlight, setDismissedHighlight] = useState<string>('');
  const orderDrawerRef = useRef<HTMLDivElement | null>(null);

  // Track seen PENDING order IDs to fire Sonner toast when a new PENDING order arrives
  const seenPendingIdsRef = useRef<Set<string> | null>(null);

  // Fetch branches for branch assignment, branch badge & filter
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

  // Fetch orders with 15s automatic polling (branch-scoped for BRANCH_MANAGER)
  const effectiveQueryBranchId = isManagerRole
    ? managerBranchId
    : selectedBranchId || undefined;

  // Fetch STAFF list for Admin / Branch Manager staff filter dropdown
  const { data: staffOptions = [] } = useQuery<User[]>({
    queryKey: ['portal-orders-staff-filter', effectiveQueryBranchId || 'ALL'],
    queryFn: () =>
      usersApi.getAll({
        role: 'STAFF',
        branchId: effectiveQueryBranchId,
      }),
    enabled: !isStaffRole,
    staleTime: 60_000,
  });

  const effectiveStaffId =
    !isStaffRole && selectedStaffId !== 'ALL' ? selectedStaffId : undefined;
  const effectiveSource =
    !isStaffRole && selectedSource !== 'ALL' ? selectedSource : undefined;

  const {
    data: ordersRes,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: [
      'portal-orders',
      isStaffRole ? 'STAFF' : isManagerRole ? 'MANAGER' : 'ADMIN',
      effectiveQueryBranchId || 'ALL',
      effectiveStaffId || 'ALL',
      effectiveSource || 'ALL',
      activeTab,
      debouncedSearch,
      page,
      pageSize,
    ],
    queryFn: () =>
      ordersApi.getAllPaged({
        branchId: effectiveQueryBranchId,
        staffId: effectiveStaffId,
        source: effectiveSource,
        statusGroup:
          activeTab === 'ALL'
            ? undefined
            : activeTab === 'ARCHIVED_GROUP'
            ? 'CANCELLED_GROUP'
            : activeTab,
        includeArchived: activeTab === 'ARCHIVED_GROUP' ? true : undefined,
        search: debouncedSearch || undefined,
        page,
        limit: pageSize,
      }),
    refetchInterval: 15000,
    placeholderData: (prev) => prev,
  });
  const rawOrders = ordersRes?.data ?? [];
  const ordersMeta = ordersRes?.meta;

  useRealtimeEvent(
    [
      REALTIME_EVENTS.ORDER_CREATED,
      REALTIME_EVENTS.ORDER_UPDATED,
      REALTIME_EVENTS.INVENTORY_UPDATED,
      REALTIME_EVENTS.BRANCH_UPDATED,
    ],
    (_payload, eventName) => {
      queryClient.invalidateQueries({ queryKey: ['portal-orders'] });
      queryClient.invalidateQueries({ queryKey: ['order-drawer-branch-stock'] });
      if (eventName === REALTIME_EVENTS.BRANCH_UPDATED) {
        queryClient.invalidateQueries({ queryKey: ['branches'] });
      }
      if (eventName === REALTIME_EVENTS.ORDER_CREATED) {
        toast.info(t.realtime.newOrderToast);
      }
    }
  );

  const orders = useMemo(() => {
    // STAFF: Backend strictly scopes to own POS orders — FE must not client-filter further
    let list = rawOrders;
    if (!isStaffRole && isManagerRole && managerBranchId) {
      list = rawOrders.filter(
        (o) => !o.branchId || o.branchId === managerBranchId || o.branch?.id === managerBranchId
      );
    }
    if (activeTab === 'ARCHIVED_GROUP') {
      return list.filter((o) => o.status === 'CANCELLED' && isOrderArchived(o));
    }
    // Hide cancelled orders from default main list unless explicitly viewing Cancelled tab or searching
    if (activeTab === 'ALL' && !debouncedSearch && !highlightParam) {
      return list.filter((o) => o.status !== 'CANCELLED');
    }
    return list;
  }, [rawOrders, isStaffRole, isManagerRole, managerBranchId, activeTab, debouncedSearch, highlightParam]);

  // Detect newly arrived PENDING orders on polling (BE trả pendingOrders trong meta)
  useEffect(() => {
    const pending = ordersMeta?.pendingOrders;
    if (!pending) return;
    if (seenPendingIdsRef.current === null) {
      seenPendingIdsRef.current = new Set(pending.map((o) => o.id));
      return;
    }
    pending.forEach((o) => {
      if (!seenPendingIdsRef.current?.has(o.id)) {
        seenPendingIdsRef.current?.add(o.id);
        toast.info(
          locale === 'en'
            ? `New pending order received: ${o.orderCode}`
            : `Có đơn hàng mới chờ xác nhận: ${o.orderCode}`
        );
      }
    });
  }, [ordersMeta, locale]);

  const selectedOrder = useMemo(() => {
    if (rawSelectedOrder) {
      return orders.find((o) => o.id === rawSelectedOrder.id) ?? rawSelectedOrder;
    }
    if (highlightParam && dismissedHighlight !== highlightParam) {
      return (
        rawOrders.find(
          (o) =>
            o.id === highlightParam ||
            o.orderCode.toLowerCase() === highlightParam.toLowerCase()
        ) ?? null
      );
    }
    return null;
  }, [orders, rawOrders, rawSelectedOrder, highlightParam, dismissedHighlight]);

  const closeOrderDrawer = () => {
    setSelectedOrder(null);
    if (highlightParam) setDismissedHighlight(highlightParam);
  };

  useLockBodyScroll(Boolean(selectedOrder), orderDrawerRef);

  useEffect(() => {
    if (!selectedOrder) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedOrder(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedOrder]);

  const selectedBreakdown = selectedOrder ? getOrderMoneyBreakdown(selectedOrder) : null;

  // Fallback live stock lookup for selected order's branch when item.currentBranchRemainingQty is not returned
  const selectedOrderBranchId =
    selectedOrder?.branchId || selectedOrder?.branch?.id || managerBranchId || null;

  const { data: selectedBranchAvailability = [] } = useQuery({
    queryKey: ['order-drawer-branch-stock', selectedOrderBranchId, locale],
    queryFn: () => inventoryApi.getBranchAvailability(selectedOrderBranchId!, locale),
    enabled: Boolean(selectedOrder && selectedOrderBranchId),
    staleTime: 15 * 1000,
  });

  const selectedBranchStockMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of selectedBranchAvailability) {
      map.set(
        entry.productId,
        sanitizeAvailableQty(entry.availableQty ?? entry.totalAvailable ?? 0)
      );
    }
    return map;
  }, [selectedBranchAvailability]);

  const updateStatusMutation = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: OrderStatus }) =>
      ordersApi.updateStatus(orderId, status),
    onMutate: ({ orderId }) => {
      setUpdatingOrderId(orderId);
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['portal-orders'] });
      queryClient.invalidateQueries({ queryKey: ['portal-shell-orders'] });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      queryClient.invalidateQueries({ queryKey: ['order-drawer-branch-stock'] });
      queryClient.invalidateQueries({ queryKey: ['product-branch-availability'] });
      toast.success(
        locale === 'en'
          ? `Order ${updated.orderCode} → ${updated.status}`
          : `Đã chuyển đơn ${updated.orderCode} sang ${t.ordersPage.statuses[updated.status]}`
      );
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Failed to update order status' : 'Không thể cập nhật trạng thái đơn'
        )
      );
    },
    onSettled: () => {
      setUpdatingOrderId(null);
    },
  });

  const assignBranchMutation = useMutation({
    mutationFn: ({ orderId, branchId }: { orderId: string; branchId: string }) =>
      ordersApi.assignBranch(orderId, branchId),
    onMutate: ({ orderId }) => {
      setUpdatingOrderId(orderId);
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['portal-orders'] });
      queryClient.invalidateQueries({ queryKey: ['portal-shell-orders'] });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      const assignedName = updated.branch
        ? getLocalizedBranchName(updated.branch, locale)
        : branches.find((b) => b.id === updated.branchId)?.name || 'Cobi Bread';
      toast.success(
        locale === 'en'
          ? `Assigned order ${updated.orderCode} to ${assignedName}`
          : `Đã điều phối đơn ${updated.orderCode} về ${assignedName}`
      );
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Failed to assign branch' : 'Không thể điều phối chi nhánh'
        )
      );
    },
    onSettled: () => {
      setUpdatingOrderId(null);
    },
  });

  const cancelPosMutation = useMutation({
    mutationFn: (orderId: string) => staffApi.cancelPosOrder(orderId),
    onMutate: (orderId) => {
      setUpdatingOrderId(orderId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portal-orders'] });
      queryClient.invalidateQueries({ queryKey: ['portal-shell-orders'] });
      queryClient.invalidateQueries({ queryKey: ['staff-sales-report'] });
      queryClient.invalidateQueries({ queryKey: ['staff-pos-availability'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      toast.success(t.staffPortal.cancelPosSuccessToast);
      setCancellingPosOrder(null);
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Failed to cancel POS order' : 'Không thể hủy đơn POS'
        )
      );
    },
    onSettled: () => {
      setUpdatingOrderId(null);
    },
  });

  const invalidateAfterCancelledOrderMutation = () => {
    queryClient.invalidateQueries({ queryKey: ['portal-orders'] });
    queryClient.invalidateQueries({ queryKey: ['portal-shell-orders'] });
    queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
    queryClient.invalidateQueries({ queryKey: ['order-drawer-branch-stock'] });
    queryClient.invalidateQueries({ queryKey: ['admin-overview-analytics'] });
    queryClient.invalidateQueries({ queryKey: ['branch-overview-analytics'] });
  };

  const restoreOrderMutation = useMutation({
    mutationFn: (orderId: string) => ordersApi.restore(orderId),
    onMutate: (orderId) => setUpdatingOrderId(orderId),
    onSuccess: (restored) => {
      invalidateAfterCancelledOrderMutation();
      setRestoringOrder(null);
      setSelectedOrder((curr) => (curr?.id === restored.id ? null : curr));
      toast.success(
        `${t.cancelledOrders.restoreSuccessToast} (${restored.orderCode})`
      );
    },
    onError: (err: unknown) => {
      toast.error(
        getCancelledOrderErrorMessage(
          err,
          t.cancelledOrders.restoreErrorFallback,
          'restore'
        )
      );
    },
    onSettled: () => setUpdatingOrderId(null),
  });

  const recreateOrderMutation = useMutation({
    mutationFn: (orderId: string) => ordersApi.recreate(orderId),
    onMutate: (orderId) => setUpdatingOrderId(orderId),
    onSuccess: (created) => {
      invalidateAfterCancelledOrderMutation();
      setRecreatingOrder(null);
      setActiveTab('PENDING_GROUP');
      setPage(1);
      setDismissedHighlight('');
      setSelectedOrder(created);
      const basePath =
        mode === 'ADMIN'
          ? '/admin/orders'
          : mode === 'STAFF'
          ? '/staff/orders'
          : '/manager/orders';
      router.replace(
        `${basePath}?tab=PENDING_GROUP&highlight=${encodeURIComponent(created.orderCode)}`,
        { scroll: false }
      );
      toast.success(
        `${t.cancelledOrders.recreateSuccessPrefix} ${created.orderCode}`
      );
    },
    onError: (err: unknown) => {
      toast.error(
        getCancelledOrderErrorMessage(
          err,
          t.cancelledOrders.recreateErrorFallback,
          'recreate'
        )
      );
    },
    onSettled: () => setUpdatingOrderId(null),
  });

  const archiveOrderMutation = useMutation({
    mutationFn: (orderId: string) => ordersApi.archive(orderId),
    onMutate: (orderId) => setUpdatingOrderId(orderId),
    onSuccess: (archived) => {
      invalidateAfterCancelledOrderMutation();
      setArchivingOrder(null);
      if (activeTab !== 'ARCHIVED_GROUP') {
        setSelectedOrder((curr) => (curr?.id === archived.id ? null : curr));
      }
      toast.success(
        `${t.cancelledOrders.archiveSuccessToast} (${archived.orderCode})`
      );
    },
    onError: (err: unknown) => {
      toast.error(
        getCancelledOrderErrorMessage(
          err,
          t.cancelledOrders.archiveErrorFallback,
          'archive'
        )
      );
    },
    onSettled: () => setUpdatingOrderId(null),
  });

  useTrackGlobalLoading(
    updateStatusMutation.isPending ||
      assignBranchMutation.isPending ||
      cancelPosMutation.isPending ||
      restoreOrderMutation.isPending ||
      recreateOrderMutation.isPending ||
      archiveOrderMutation.isPending
  );

  const rawAllCount = ordersMeta?.statusCounts?.ALL ?? orders.length;
  const cancelledCount = ordersMeta?.statusCounts?.CANCELLED_GROUP ?? 0;
  const tabCounts = {
    ALL: ordersMeta?.statusCounts
      ? Math.max(0, rawAllCount - cancelledCount)
      : orders.length,
    PENDING_GROUP: ordersMeta?.statusCounts?.PENDING_GROUP ?? 0,
    PREPARING_GROUP: ordersMeta?.statusCounts?.PREPARING_GROUP ?? 0,
    SHIPPING_GROUP: ordersMeta?.statusCounts?.SHIPPING_GROUP ?? 0,
    COMPLETED_GROUP: ordersMeta?.statusCounts?.COMPLETED_GROUP ?? 0,
    CANCELLED_GROUP: cancelledCount,
  };

  const filteredOrders = orders;
  const paginatedOrders = orders;
  const safePage = ordersMeta?.page ?? page;

  // Quick 1-click progression buttons
  const getNextActions = (
    status: OrderStatus
  ): Array<{ target: OrderStatus; label: string; variant: 'primary' | 'danger' }> => {
    switch (status) {
      case 'PENDING':
      case 'PAID':
        return [
          {
            target: 'CONFIRMED',
            label: locale === 'en' ? 'Confirm' : 'Duyệt đơn',
            variant: 'primary',
          },
          {
            target: 'CANCELLED',
            label: locale === 'en' ? 'Cancel' : 'Hủy',
            variant: 'danger',
          },
        ];
      case 'CONFIRMED':
        return [
          {
            target: 'PROCESSING',
            label: locale === 'en' ? 'Prepare' : 'Làm bánh',
            variant: 'primary',
          },
          {
            target: 'CANCELLED',
            label: locale === 'en' ? 'Cancel' : 'Hủy',
            variant: 'danger',
          },
        ];
      case 'PROCESSING':
        return [
          {
            target: 'SHIPPING',
            label: locale === 'en' ? 'Dispatch' : 'Giao bánh',
            variant: 'primary',
          },
        ];
      case 'SHIPPING':
        return [
          {
            target: 'DELIVERED',
            label: locale === 'en' ? 'Complete' : 'Hoàn thành',
            variant: 'primary',
          },
        ];
      default:
        return [];
    }
  };

  const { data: packingSlip, isFetching: isLoadingPackingSlip } = useQuery<OrderPackingSlip>({
    queryKey: ['order-packing-slip', selectedOrder?.id, locale],
    queryFn: () => ordersApi.getPackingSlip(selectedOrder!.id, locale),
    enabled: Boolean(selectedOrder?.id),
    staleTime: 15 * 1000,
  });

  const handlePrintSlip = () => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    document.body.classList.add('cobi-printing-slip');
    const cleanup = () => {
      document.body.classList.remove('cobi-printing-slip');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  };

  const handleRefresh = async () => {
    const res = await refetch();
    if (res.isError) {
      toast.error(
        locale === 'en' ? 'Failed to refresh orders' : 'Không thể làm mới danh sách đơn hàng'
      );
    } else {
      toast.success(
        locale === 'en' ? 'Order list refreshed' : 'Đã cập nhật danh sách đơn hàng mới nhất'
      );
    }
  };

  const renderOrderSourceBadge = (order: Order) => {
    const src = resolveOrderSource(order);
    const label =
      src === 'B2B'
        ? t.b2bRevenue.sourceB2b
        : src === 'POS'
        ? t.b2bRevenue.sourcePos
        : t.b2bRevenue.sourceRetail;
    return (
      <span
        className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${ORDER_SOURCE_BADGE_STYLES[src]}`}
      >
        {label}
      </span>
    );
  };

  const orderColumns: DataTableColumn<Order>[] = [
    {
      key: 'orderCode',
      header: locale === 'en' ? 'Order' : 'Đơn Hàng',
      className: 'whitespace-nowrap',
      render: (order) => (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedOrder(order)}
              className="font-mono text-xs font-bold text-[#F37021] hover:underline cursor-pointer"
            >
              {order.orderCode}
            </button>
            {renderOrderSourceBadge(order)}
          </div>
          <span className="text-[11px] text-stone-400 block">
            {formatDateTime(order.createdAt, locale)}
          </span>
        </div>
      ),
    },
    {
      key: 'customer',
      header: locale === 'en' ? 'Customer' : 'Khách Hàng',
      render: (order) => (
        <div>
          <p className="font-bold text-[#231812] text-xs">
            {order.shippingAddress?.recipientName || order.user?.fullName}
          </p>
          <p className="text-[11px] text-stone-500 font-mono">
            {order.shippingAddress?.phone}
          </p>
          <span className="inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">
            {order.deliveryType} • {order.paymentMethod}
          </span>
        </div>
      ),
    },
    {
      key: 'branch',
      header: locale === 'en' ? 'Branch & Staff' : 'Chi Nhánh & NV',
      className: 'whitespace-nowrap text-xs',
      render: (order) => {
        const isUpdating = updatingOrderId === order.id;
        const staffName = resolveOrderStaffName(order);
        return (
          <div className="space-y-1">
            {!order.branchId && !order.branch ? (
              <div className="space-y-1">
                <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  {locale === 'en' ? 'Unassigned' : 'Chưa điều phối'}
                </span>
                {!isStaffRole && (
                  <BranchSelect
                    className="w-44"
                    triggerClassName="h-8 border-amber-300 text-[11px]"
                    ariaLabel="Assign branch"
                    disabled={isUpdating}
                    value=""
                    placeholder={
                      locale === 'en' ? '+ Assign branch...' : '+ Gán chi nhánh...'
                    }
                    onValueChange={(val) => {
                      if (val) {
                        assignBranchMutation.mutate({ orderId: order.id, branchId: val });
                      }
                    }}
                    branches={branches}
                  />
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <span className="font-semibold text-[#231812] block">
                  {order.branch
                    ? getLocalizedBranchName(order.branch, locale)
                    : branches.find((b) => b.id === order.branchId)?.name || 'Cobi Bread'}
                </span>
                {!isManagerRole &&
                  (order.status === 'PENDING' || order.status === 'PAID') && (
                    <BranchSelect
                      className="w-44"
                      triggerClassName="h-8 bg-[#F8F7F4] text-[11px] font-medium"
                      ariaLabel="Reassign branch"
                      disabled={isUpdating}
                      value={order.branchId || order.branch?.id || ''}
                      onValueChange={(val) => {
                        if (val && val !== order.branchId) {
                          assignBranchMutation.mutate({
                            orderId: order.id,
                            branchId: val,
                          });
                        }
                      }}
                      branches={branches}
                    />
                  )}
              </div>
            )}
            {staffName && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-semibold max-w-[160px] truncate" title={staffName}>
                {staffName}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'items',
      header: locale === 'en' ? 'Items & FEFO Batch' : 'Món Bánh & Lô FEFO',
      className: 'max-w-sm',
      render: (order) => (
        <div className="space-y-1.5">
          {(order.items ?? []).slice(0, 2).map((item) => {
            const remaining = item.currentBranchRemainingQty;
            return (
              <div key={item.id} className="text-xs flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-[#231812] truncate">
                  {item.quantity}x{' '}
                  {item.product
                    ? getLocalizedProductName(item.product, locale)
                    : item.productId}
                </span>
                {item.batch?.batchCode && (
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-orange-50 text-[#F37021] border border-orange-200 shrink-0">
                    {item.batch.batchCode}
                  </span>
                )}
                {typeof remaining === 'number' && (
                  <span
                    className={`inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 tabular-nums ${
                      remaining <= 0
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : remaining <= 5
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {remaining <= 0
                      ? t.portalFlow.outOfStockShort
                      : `${t.portalFlow.remainingShortPrefix} ${remaining}`}
                  </span>
                )}
              </div>
            );
          })}
          {(order.items ?? []).length > 2 && (
            <span className="text-[11px] text-stone-400">
              +{(order.items ?? []).length - 2}{' '}
              {locale === 'en' ? 'more items' : 'món khác'}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'total',
      header: locale === 'en' ? 'Total' : 'Tổng Tiền',
      headerClassName: 'text-right',
      className: 'text-right whitespace-nowrap font-bold text-[#F37021] tabular-nums',
      render: (order) => formatVND(order.totalAmount),
    },
    {
      key: 'status',
      header: locale === 'en' ? 'Status' : 'Trạng Thái',
      className: 'whitespace-nowrap',
      render: (order) => (
        <div className="inline-flex items-center gap-1.5 flex-wrap">
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${STATUS_STYLE[order.status]}`}
          >
            {t.ordersPage.statuses[order.status]}
          </span>
          {isOrderArchived(order) && (
            <span
              className={`inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${ARCHIVED_ORDER_BADGE_STYLE}`}
            >
              {t.cancelledOrders.archivedBadge}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: locale === 'en' ? 'Actions' : 'Thao Tác',
      stickyRight: true,
      headerClassName: 'text-right',
      className: 'text-right whitespace-nowrap',
      render: (order) => {
        const canModify = canUserModifyOrder(order, user);
        const nextActions = canModify ? getNextActions(order.status) : [];
        const canCancelPos =
          canModify && isPosOrder(order) && order.status === 'DELIVERED';
        const canConfirmTransfer =
          !payosActive &&
          canRoleConfirmManualPayment(user?.role) &&
          (order.paymentMethod === 'VIETQR' ||
            order.paymentMethod === 'BANK_TRANSFER') &&
          order.paymentStatus === 'UNPAID' &&
          order.status !== 'CANCELLED';
        const cancelledActions = getCancelledOrderActionsAvailability(order, user);
        const isUpdating = updatingOrderId === order.id;
        return (
          <div className="inline-flex items-center justify-end gap-1.5">
            {canConfirmTransfer && (
              <IconActionButton
                icon={
                  isUpdating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )
                }
                label={t.vietQr.confirmPaymentBtn}
                tone="success"
                disabled={isUpdating}
                onClick={() => setConfirmingPaymentOrder(order)}
              />
            )}
            {cancelledActions.canRestore && (
              <IconActionButton
                icon={<RotateCcw className="w-3.5 h-3.5" />}
                label={t.cancelledOrders.restoreLabel}
                tone="success"
                disabled={isUpdating}
                onClick={() => setRestoringOrder(order)}
              />
            )}
            {cancelledActions.canRecreate && (
              <IconActionButton
                icon={<CopyPlus className="w-3.5 h-3.5" />}
                label={t.cancelledOrders.recreateLabel}
                tone="primary"
                disabled={isUpdating}
                onClick={() => setRecreatingOrder(order)}
              />
            )}
            {cancelledActions.canArchive && (
              <IconActionButton
                icon={<Archive className="w-3.5 h-3.5" />}
                label={t.cancelledOrders.archiveLabel}
                tone="neutral"
                disabled={isUpdating}
                onClick={() => setArchivingOrder(order)}
              />
            )}
            {nextActions.map((act) => (
              <IconActionButton
                key={act.target}
                icon={
                  isUpdating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : act.variant === 'danger' ? (
                    <XCircle className="w-3.5 h-3.5" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )
                }
                label={act.label}
                tone={act.variant === 'danger' ? 'danger' : 'primary'}
                disabled={isUpdating}
                onClick={() =>
                  updateStatusMutation.mutate({
                    orderId: order.id,
                    status: act.target,
                  })
                }
              />
            ))}

            {canCancelPos && (
              <IconActionButton
                icon={<XCircle className="w-3.5 h-3.5" />}
                label={t.staffPortal.cancelPosBtn}
                tone="danger"
                disabled={isUpdating}
                onClick={() => setCancellingPosOrder(order)}
              />
            )}

            <IconActionButton
              icon={<Eye className="w-3.5 h-3.5" />}
              label={locale === 'en' ? 'Order Details' : 'Xem chi tiết & In phiếu'}
              tone="neutral"
              onClick={() => setSelectedOrder(order)}
            />
          </div>
        );
      },
    },
  ];

  return (
    <>
      <AdminListShell
        header={
          <PortalPageHeader
            compact
            badge={
              !isManagerRole
                ? 'HQ Order Center'
                : isStaffRole
                ? locale === 'en'
                  ? 'Branch Counter Orders'
                  : 'Đơn Hàng Chi Nhánh (Nhân Viên)'
                : 'Branch Fulfillment'
            }
            badgeExtra={
              <>
                {isManagerRole && resolvedBranchName && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 text-stone-700 border border-stone-200">
                    {t.portalFlow.managerBranchBadge}: {resolvedBranchName}
                  </span>
                )}
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {locale === 'en' ? 'Live 15s' : 'Tự động cập nhật 15s'}
                </span>
              </>
            }
            title={
              !isManagerRole
                ? locale === 'en'
                  ? 'All-Branch Order Management'
                  : 'Quản Lý Đơn Hàng Toàn Hệ Thống'
                : locale === 'en'
                ? `Branch Orders${resolvedBranchName ? ` — ${resolvedBranchName}` : ''}`
                : `Đơn Hàng Chi Nhánh${resolvedBranchName ? ` — ${resolvedBranchName}` : ''}`
            }
            description={
              locale === 'en'
                ? '1-click status transitions, branch dispatching, FEFO batch inspection, and live remaining branch stock.'
                : 'Duyệt đơn 1-click, điều phối chi nhánh, kiểm tra lô bánh FEFO xuất kho và theo dõi tồn còn lại tại chi nhánh.'
            }
            icon={<ClipboardList className="w-6 h-6" />}
            rightSlot={
              <>
                {!isStaffRole && (
                  <div className="w-full sm:w-44">
                    <Select
                      value={selectedSource}
                      onValueChange={(val) => {
                        setSelectedSource(val as 'ALL' | OrderSource);
                        setPage(1);
                      }}
                    >
                      <SelectTrigger
                        aria-label={t.b2bRevenue.sourceFilterLabel}
                        className="h-10 bg-[#F8F7F4]"
                      >
                        <SelectValue placeholder={t.b2bRevenue.filterAllSources} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">
                          {t.b2bRevenue.filterAllSources}
                          {typeof ordersMeta?.sourceCounts?.ALL === 'number'
                            ? ` (${ordersMeta.sourceCounts.ALL})`
                            : ''}
                        </SelectItem>
                        <SelectItem value="RETAIL">
                          {t.b2bRevenue.sourceRetail}
                          {typeof ordersMeta?.sourceCounts?.RETAIL === 'number'
                            ? ` (${ordersMeta.sourceCounts.RETAIL})`
                            : ''}
                        </SelectItem>
                        <SelectItem value="POS">
                          {t.b2bRevenue.sourcePos}
                          {typeof ordersMeta?.sourceCounts?.POS === 'number'
                            ? ` (${ordersMeta.sourceCounts.POS})`
                            : ''}
                        </SelectItem>
                        <SelectItem value="B2B">
                          {t.b2bRevenue.sourceB2b}
                          {typeof ordersMeta?.sourceCounts?.B2B === 'number'
                            ? ` (${ordersMeta.sourceCounts.B2B})`
                            : ''}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {!isStaffRole && (
                  <div className="w-full sm:w-52">
                    <Select
                      value={selectedStaffId}
                      onValueChange={(val) => {
                        setSelectedStaffId(val);
                        setPage(1);
                      }}
                    >
                      <SelectTrigger
                        aria-label={t.staffPortal.filterByStaffLabel}
                        className="h-10 bg-[#F8F7F4]"
                      >
                        <SelectValue placeholder={t.staffPortal.allStaffOption} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">
                          {t.staffPortal.allStaffOption}
                        </SelectItem>
                        {staffOptions.map((st) => (
                          <SelectItem key={st.id} value={st.id}>
                            {st.fullName}
                            {!isManagerRole && st.branch?.name
                              ? ` (${getLocalizedBranchName(st.branch, locale)})`
                              : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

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
        toolbar={
          <div className="bg-white rounded-2xl p-3 sm:p-4 border border-black/5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
            <FilterPills<OrderTabGroup>
              value={activeTab}
              onChange={(next) => {
                setActiveTab(next);
                setPage(1);
              }}
              items={[
                {
                  id: 'ALL',
                  label: locale === 'en' ? 'Active' : 'Hoạt động',
                  count: tabCounts.ALL,
                },
                {
                  id: 'PENDING_GROUP',
                  label: locale === 'en' ? 'Pending Approval' : 'Chờ duyệt',
                  count: tabCounts.PENDING_GROUP,
                },
                {
                  id: 'PREPARING_GROUP',
                  label: locale === 'en' ? 'Preparing' : 'Đang làm',
                  count: tabCounts.PREPARING_GROUP,
                },
                {
                  id: 'SHIPPING_GROUP',
                  label: locale === 'en' ? 'Out for Delivery' : 'Đang giao',
                  count: tabCounts.SHIPPING_GROUP,
                },
                {
                  id: 'COMPLETED_GROUP',
                  label: locale === 'en' ? 'Completed' : 'Hoàn thành',
                  count: tabCounts.COMPLETED_GROUP,
                },
                {
                  id: 'CANCELLED_GROUP',
                  label: locale === 'en' ? 'Cancelled' : 'Đã hủy',
                  count: tabCounts.CANCELLED_GROUP,
                },
                {
                  id: 'ARCHIVED_GROUP',
                  label: t.cancelledOrders.tabArchived,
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
                    ? 'Search order code, customer, phone...'
                    : 'Tìm mã đơn, tên khách, SĐT...'
                }
                className="h-9 sm:h-10 w-full pl-9 pr-4 rounded-xl bg-[#F8F7F4] border border-black/5 text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>
          </div>
        }
      >
        <PortalDataTable<Order>
          fillHeight
          stickyHeader
          columns={orderColumns}
          data={paginatedOrders}
          keyExtractor={(order) => order.id}
          isLoading={isLoading}
          loadingRows={5}
          errorState={
            isError ? (
              <EmptyState
                icon={<ClipboardList className="w-6 h-6 text-red-500" />}
                title={t.ordersPage.errorLoading}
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
          rowClassName={(order) => {
            const isHighlighted =
              Boolean(highlightParam) &&
              (order.orderCode.toLowerCase() === highlightParam.toLowerCase() ||
                order.id === highlightParam);
            if (isHighlighted) {
              return 'group bg-orange-50/70 ring-1 ring-inset ring-orange-300 transition-colors';
            }
            return 'group transition-colors hover:bg-stone-50/80';
          }}
          emptyState={
            <EmptyState
              icon={<ClipboardList className="w-6 h-6" />}
              title={
                locale === 'en'
                  ? 'No orders match the current filter'
                  : 'Không có đơn hàng nào khớp bộ lọc'
              }
              description={
                locale === 'en'
                  ? 'Try clearing the search query or switching status tabs.'
                  : 'Hãy thử đổi tab trạng thái hoặc xóa từ khóa tìm kiếm.'
              }
            />
          }
          footer={
            <TablePagination
              currentPage={safePage}
              totalItems={ordersMeta?.total ?? filteredOrders.length}
              pageSize={pageSize}
              totalPagesOverride={ordersMeta?.totalPages}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              itemLabel={locale === 'en' ? 'orders' : 'đơn'}
            />
          }
        />
      </AdminListShell>

      {/* Order Detail Slide-Over Drawer + Printable Packing Slip */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex justify-end overscroll-contain"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={closeOrderDrawer}
          />
          <div
            ref={orderDrawerRef}
            tabIndex={-1}
            {...{ [SCROLL_LOCK_ALLOW_ATTR]: 'true' }}
            className="relative w-full max-w-xl bg-white h-dvh max-h-dvh shadow-2xl z-10 flex flex-col overflow-hidden overscroll-contain outline-none"
          >
            {/* Drawer Header */}
            <div className="p-5 shrink-0 border-b border-stone-200 bg-[#F8F7F4] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src={BRAND_ASSETS.logo}
                  alt="COBI BREAD"
                  className="h-7 w-auto object-contain"
                />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-[#231812] font-mono">
                      {selectedOrder.orderCode}
                    </h3>
                    {renderOrderSourceBadge(selectedOrder)}
                    {isOrderArchived(selectedOrder) && (
                      <span
                        className={`inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${ARCHIVED_ORDER_BADGE_STYLE}`}
                      >
                        {t.cancelledOrders.archivedBadge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-500">
                    {formatDateTime(selectedOrder.createdAt, locale)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isLoadingPackingSlip}
                  onClick={handlePrintSlip}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#231812] hover:bg-[#F37021] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  {isLoadingPackingSlip ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Printer className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isLoadingPackingSlip
                      ? t.packingSlip.loadingSlip
                      : locale === 'en'
                      ? 'Print Slip'
                      : 'In phiếu soạn bánh'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={closeOrderDrawer}
                  className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Drawer Body */}
            <div className="portal-thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-6 space-y-6 text-xs">
              {/* Timeline Progression */}
              <div className="space-y-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 block">
                  {locale === 'en' ? 'Fulfillment Timeline' : 'Tiến Trình Xử Lý Đơn Hàng'}
                </span>
                {selectedOrder.status === 'CANCELLED' ? (() => {
                  const extra = selectedOrder as Order & {
                    cancelReason?: string | null;
                    cancelledBy?: string | { fullName?: string; email?: string } | null;
                    cancelledByName?: string | null;
                    cancelledAt?: string | null;
                  };
                  const actorName =
                    extra.cancelledByName ||
                    (typeof extra.cancelledBy === 'string'
                      ? extra.cancelledBy
                      : extra.cancelledBy?.fullName || extra.cancelledBy?.email) ||
                    null;
                  return (
                    <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 space-y-1.5">
                      <div className="font-semibold flex items-center gap-2">
                        <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          {locale === 'en'
                            ? 'This order was cancelled and FEFO stock was restored.'
                            : 'Đơn hàng đã bị hủy (tồn kho lô FEFO đã được hoàn lại).'}
                        </span>
                      </div>
                      {(extra.cancelReason || actorName || extra.cancelledAt) && (
                        <div className="pl-6 text-[11px] text-red-700/90 space-y-0.5">
                          {extra.cancelReason && (
                            <p>
                              <span className="font-semibold">
                                {locale === 'en' ? 'Reason:' : 'Lý do hủy:'}
                              </span>{' '}
                              {extra.cancelReason}
                            </p>
                          )}
                          {actorName && (
                            <p>
                              <span className="font-semibold">
                                {locale === 'en' ? 'Cancelled by:' : 'Người hủy:'}
                              </span>{' '}
                              {actorName}
                            </p>
                          )}
                          {extra.cancelledAt && (
                            <p>
                              <span className="font-semibold">
                                {locale === 'en' ? 'Time:' : 'Thời điểm:'}
                              </span>{' '}
                              {formatDateTime(extra.cancelledAt, locale)}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })() : (
                  <div className="grid grid-cols-5 gap-1.5">
                    {TIMELINE_STEPS.map((step, idx) => {
                      const currentIdx = TIMELINE_STEPS.indexOf(
                        selectedOrder.status === 'PAID' ? 'PENDING' : selectedOrder.status
                      );
                      const isDone = idx <= currentIdx;
                      return (
                        <div
                          key={step}
                          className={`p-2 rounded-xl border text-center space-y-1 ${
                            isDone
                              ? 'bg-orange-50/80 border-[#F37021] text-[#231812]'
                              : 'bg-stone-50 border-stone-200 text-stone-400'
                          }`}
                        >
                          <div className="flex justify-center">
                            {idx === 0 && <Clock className="w-3.5 h-3.5 text-[#F37021]" />}
                            {idx === 1 && <CheckCircle2 className="w-3.5 h-3.5 text-[#F37021]" />}
                            {idx === 2 && <ChefHat className="w-3.5 h-3.5 text-[#F37021]" />}
                            {idx === 3 && <Truck className="w-3.5 h-3.5 text-[#F37021]" />}
                            {idx === 4 && <PackageCheck className="w-3.5 h-3.5 text-emerald-600" />}
                          </div>
                          <span className="text-[10px] font-bold block truncate">
                            {t.ordersPage.statuses[step]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Customer & Branch Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F8F7F4] rounded-2xl p-4 border border-black/5">
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase text-stone-400 block">
                    {locale === 'en' ? 'Recipient Details' : 'Thông tin người nhận'}
                  </span>
                  <p className="font-bold text-[#231812] flex items-center gap-1.5">
                    <UserIcon className="w-3.5 h-3.5 text-[#F37021]" />
                    {selectedOrder.shippingAddress?.recipientName || selectedOrder.user?.fullName}
                  </p>
                  <p className="font-mono text-stone-700 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-stone-400" />
                    {selectedOrder.shippingAddress?.phone}
                  </p>
                  {(selectedOrder.customerEmail || selectedOrder.user?.email) && (
                    <p className="text-stone-600 flex items-center gap-1.5 break-all">
                      <Mail className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                      <span>{selectedOrder.customerEmail || selectedOrder.user?.email}</span>
                    </p>
                  )}
                  <p className="text-stone-600 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                    <span>{selectedOrder.shippingAddress?.address}</span>
                  </p>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase text-stone-400 block">
                    {locale === 'en' ? 'Fulfillment & Payment' : 'Chi nhánh & Thanh toán'}
                  </span>
                  {!selectedOrder.branchId && !selectedOrder.branch ? (
                    <div className="space-y-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                        <Store className="w-3 h-3 text-amber-600" />
                        {locale === 'en' ? 'Unassigned — Select Branch' : 'Chưa điều phối — Chọn chi nhánh'}
                      </span>
                      {!isManagerRole && (
                        <BranchSelect
                          triggerClassName="h-9 border-amber-300"
                          ariaLabel="Assign branch in drawer"
                          disabled={updatingOrderId === selectedOrder.id}
                          value=""
                          placeholder={
                            locale === 'en'
                              ? '-- Select fulfilling branch --'
                              : '-- Chọn chi nhánh xử lý --'
                          }
                          onValueChange={(val) => {
                            if (val) {
                              assignBranchMutation.mutate({
                                orderId: selectedOrder.id,
                                branchId: val,
                              });
                            }
                          }}
                          branches={branches}
                        />
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="font-bold text-[#231812] flex items-center gap-1.5">
                        <Store className="w-3.5 h-3.5 text-[#F37021]" />
                        {selectedOrder.branch
                          ? getLocalizedBranchName(selectedOrder.branch, locale)
                          : branches.find((b) => b.id === selectedOrder.branchId)?.name ||
                            'Cobi Bread'}
                      </p>
                      {!isManagerRole &&
                        (selectedOrder.status === 'PENDING' || selectedOrder.status === 'PAID') && (
                          <BranchSelect
                            triggerClassName="h-9 text-[11px]"
                            ariaLabel="Change branch in drawer"
                            disabled={updatingOrderId === selectedOrder.id}
                            value={selectedOrder.branchId || selectedOrder.branch?.id || ''}
                            onValueChange={(val) => {
                              if (val && val !== selectedOrder.branchId) {
                                assignBranchMutation.mutate({
                                  orderId: selectedOrder.id,
                                  branchId: val,
                                });
                              }
                            }}
                            branches={branches}
                          />
                        )}
                    </div>
                  )}
                  <p className="text-stone-700 flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-stone-400" />
                    <span>{selectedOrder.deliveryType}</span>
                  </p>
                  <p className="text-stone-700 flex items-center gap-1.5 font-mono">
                    <CreditCard className="w-3.5 h-3.5 text-stone-400" />
                    <span>
                      {selectedOrder.paymentMethod} ({selectedOrder.paymentStatus})
                    </span>
                  </p>
                  {resolveOrderStaffName(selectedOrder) && (
                    <p className="text-teal-800 font-bold flex items-center gap-1.5 pt-0.5">
                      <UserIcon className="w-3.5 h-3.5 text-teal-600" />
                      <span>
                        {t.staffPortal.staffColLabel}:{' '}
                        {resolveOrderStaffName(selectedOrder)}
                      </span>
                    </p>
                  )}
                </div>
              </div>

              {selectedOrder.note && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                  <strong className="block mb-0.5">
                    {locale === 'en' ? 'Customer Note:' : 'Ghi chú khách hàng:'}
                  </strong>
                  {selectedOrder.note}
                </div>
              )}

              {/* Packing Items List with live currentBranchRemainingQty */}
              <div className="space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block">
                  {locale === 'en'
                    ? 'Packing List, FEFO Batches & Branch Remaining Stock'
                    : 'Danh Sách Bánh, Lô FEFO & Tồn Còn Lại Tại Chi Nhánh'}
                </span>
                <div className="border border-stone-200 rounded-2xl divide-y divide-stone-100 overflow-hidden">
                  {(selectedOrder.items ?? []).map((item) => {
                    const remainingQty =
                      typeof item.currentBranchRemainingQty === 'number'
                        ? item.currentBranchRemainingQty
                        : selectedBranchStockMap.has(item.productId)
                        ? selectedBranchStockMap.get(item.productId)!
                        : null;

                    return (
                      <div
                        key={item.id}
                        className="p-3.5 flex items-center justify-between gap-3 bg-white"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#231812]">
                            {item.product
                              ? getLocalizedProductName(item.product, locale)
                              : item.productId}
                          </p>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <span className="text-stone-500">
                              {locale === 'en' ? 'Qty:' : 'SL:'}{' '}
                              <strong className="text-[#231812]">x{item.quantity}</strong> •{' '}
                              {formatVND(item.unitPrice)}
                            </span>
                            {item.batch && (
                              <span className="px-2 py-0.5 rounded bg-orange-50 text-[#F37021] border border-orange-200 font-mono text-[10px] font-bold">
                                FEFO: {item.batch.batchCode} (EXP:{' '}
                                {new Date(item.batch.expiresAt).toLocaleDateString('vi-VN')})
                              </span>
                            )}
                            {remainingQty !== null && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold tabular-nums ${
                                  remainingQty <= 0
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : remainingQty <= 5
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                <Boxes className="w-3 h-3" />
                                <span>
                                  {t.portalFlow.remainingAtBranchLabel} {remainingQty}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="font-bold text-[#231812] tabular-nums shrink-0">
                          {formatVND(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Drawer Footer: Total & Quick Status Switch */}
            <div className="p-5 shrink-0 border-t border-stone-200 bg-[#F8F7F4] space-y-3">
              {selectedBreakdown && (
                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500 font-semibold">
                      {locale === 'en' ? 'Items subtotal' : 'Tạm tính bánh'}
                    </span>
                    <span className="font-bold text-[#231812] tabular-nums">
                      {formatVND(selectedBreakdown.itemsSubtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500 font-semibold">
                      {locale === 'en' ? 'Shipping fee' : 'Phí giao hàng'}
                    </span>
                    <span className="font-bold text-[#231812] tabular-nums">
                      {formatOrderShippingFee(
                        selectedBreakdown.shippingFee,
                        selectedOrder.deliveryType,
                        locale
                      )}
                    </span>
                  </div>
                  {selectedBreakdown.discount > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-stone-500 font-semibold">
                        {locale === 'en' ? 'Discount' : 'Giảm giá'}
                      </span>
                      <span className="font-bold text-emerald-600 tabular-nums">
                        -{formatVND(selectedBreakdown.discount)}
                      </span>
                    </div>
                  )}
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-600">
                  {locale === 'en' ? 'Grand Total' : 'Tổng thanh toán'}
                </span>
                <span className="text-lg font-bold text-[#F37021] tabular-nums">
                  {formatVND(selectedOrder.totalAmount)}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {(() => {
                  const drawerCancelledActions = getCancelledOrderActionsAvailability(
                    selectedOrder,
                    user
                  );
                  const isBusy = updatingOrderId === selectedOrder.id;
                  return (
                    <>
                      {drawerCancelledActions.canRestore && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setRestoringOrder(selectedOrder)}
                          className="px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t.cancelledOrders.restoreLabel}</span>
                        </button>
                      )}
                      {drawerCancelledActions.canRecreate && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setRecreatingOrder(selectedOrder)}
                          className="px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white disabled:opacity-50"
                        >
                          <CopyPlus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t.cancelledOrders.recreateLabel}</span>
                        </button>
                      )}
                      {drawerCancelledActions.canArchive && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setArchivingOrder(selectedOrder)}
                          className="px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 bg-white hover:bg-stone-100 text-stone-700 border border-stone-200 disabled:opacity-50"
                        >
                          <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t.cancelledOrders.archiveLabel}</span>
                        </button>
                      )}
                    </>
                  );
                })()}
                {!payosActive &&
                  canRoleConfirmManualPayment(user?.role) &&
                  (selectedOrder.paymentMethod === 'VIETQR' ||
                    selectedOrder.paymentMethod === 'BANK_TRANSFER') &&
                  selectedOrder.paymentStatus === 'UNPAID' &&
                  selectedOrder.status !== 'CANCELLED' && (
                    <button
                      type="button"
                      disabled={updatingOrderId === selectedOrder.id}
                      onClick={() => setConfirmingPaymentOrder(selectedOrder)}
                      className="px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{t.vietQr.confirmPaymentBtn}</span>
                    </button>
                  )}
                {canUserModifyOrder(selectedOrder, user) &&
                  getNextActions(selectedOrder.status).map((act) => (
                    <button
                      key={act.target}
                      type="button"
                      disabled={updatingOrderId === selectedOrder.id}
                      onClick={() =>
                        updateStatusMutation.mutate({
                          orderId: selectedOrder.id,
                          status: act.target,
                        })
                      }
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                        act.variant === 'primary'
                          ? 'bg-[#F37021] hover:bg-[#D95D14] text-white shadow-md shadow-[#F37021]/20'
                          : 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
                      }`}
                    >
                      <span>{act.label}</span>
                    </button>
                  ))}
                {canUserModifyOrder(selectedOrder, user) &&
                  isPosOrder(selectedOrder) &&
                  selectedOrder.status === 'DELIVERED' && (
                    <button
                      type="button"
                      disabled={updatingOrderId === selectedOrder.id}
                      onClick={() => setCancellingPosOrder(selectedOrder)}
                      className="px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{t.staffPortal.cancelPosBtn}</span>
                    </button>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm POS Order Cancel Dialog */}
      <PortalAlertDialog
        open={Boolean(cancellingPosOrder)}
        title={t.staffPortal.cancelPosConfirmTitle}
        subtitle={cancellingPosOrder?.orderCode}
        description={t.staffPortal.cancelPosConfirmDesc}
        confirmLabel={t.staffPortal.cancelPosBtn}
        variant="danger"
        isPending={cancelPosMutation.isPending}
        onCancel={() => {
          if (!cancelPosMutation.isPending) setCancellingPosOrder(null);
        }}
        onConfirm={() => {
          if (cancellingPosOrder) {
            cancelPosMutation.mutate(cancellingPosOrder.id);
          }
        }}
      />

      <ConfirmManualPaymentModal
        order={confirmingPaymentOrder}
        onClose={() => setConfirmingPaymentOrder(null)}
      />

      {/* Restore Cancelled Order AlertDialog */}
      <PortalAlertDialog
        open={Boolean(restoringOrder)}
        title={t.cancelledOrders.restoreConfirmTitle}
        subtitle={restoringOrder?.orderCode}
        description={t.cancelledOrders.restoreConfirmDesc}
        confirmLabel={t.cancelledOrders.restoreLabel}
        variant="primary"
        isPending={restoreOrderMutation.isPending}
        onCancel={() => {
          if (!restoreOrderMutation.isPending) setRestoringOrder(null);
        }}
        onConfirm={() => {
          if (restoringOrder && !restoreOrderMutation.isPending) {
            restoreOrderMutation.mutate(restoringOrder.id);
          }
        }}
      />

      {/* Recreate Order AlertDialog */}
      <PortalAlertDialog
        open={Boolean(recreatingOrder)}
        title={t.cancelledOrders.recreateConfirmTitle}
        subtitle={recreatingOrder?.orderCode}
        description={t.cancelledOrders.recreateConfirmDesc}
        confirmLabel={t.cancelledOrders.recreateLabel}
        variant="primary"
        isPending={recreateOrderMutation.isPending}
        onCancel={() => {
          if (!recreateOrderMutation.isPending) setRecreatingOrder(null);
        }}
        onConfirm={() => {
          if (recreatingOrder && !recreateOrderMutation.isPending) {
            recreateOrderMutation.mutate(recreatingOrder.id);
          }
        }}
      />

      {/* Archive Cancelled Order AlertDialog */}
      <PortalAlertDialog
        open={Boolean(archivingOrder)}
        title={t.cancelledOrders.archiveConfirmTitle}
        subtitle={archivingOrder?.orderCode}
        description={t.cancelledOrders.archiveConfirmDesc}
        confirmLabel={t.cancelledOrders.archiveLabel}
        variant="warning"
        isPending={archiveOrderMutation.isPending}
        onCancel={() => {
          if (!archiveOrderMutation.isPending) setArchivingOrder(null);
        }}
        onConfirm={() => {
          if (archivingOrder && !archiveOrderMutation.isPending) {
            archiveOrderMutation.mutate(archivingOrder.id);
          }
        }}
      />

      {/* Isolated Printable Bakery Packing Slip (@media print only) */}
      {selectedOrder && (
        <PackingSlipPrintSheet order={selectedOrder} slip={packingSlip} />
      )}
    </>
  );
}
