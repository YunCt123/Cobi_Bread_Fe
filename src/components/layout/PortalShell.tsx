'use client';

import { isBatchExpiringWithinHours } from '@/utils/format';
import { useMounted } from '@/hooks/useMounted';
import React, { useState, useMemo, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';
import { usePayosAvailability } from '@/hooks/usePayosAvailability';
import {
  buildPortalBatchLink,
  buildPortalOrderLink,
} from '@/utils/portalDeepLinks';
import { formatCurrencyVND } from '@/utils/format';
import { trapTabKey } from '@/utils/focusTrap';
import {
  SCROLL_LOCK_ALLOW_ATTR,
  SCROLL_LOCK_TARGET_ATTR,
  useLockBodyScroll,
} from '@/hooks/useLockBodyScroll';
import {
  LayoutDashboard,
  ClipboardList,
  Boxes,
  Package,
  Layers,
  Store,
  Users,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Bell,
  LogOut,
  ExternalLink,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Building2,
  Briefcase,
  ShoppingCart,
  ClipboardCheck,
  BarChart3,
  QrCode,
  Percent,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth.store';
import {
  isAdminGlobalRoute,
  useAdminScopeStore,
} from '@/stores/adminScope.store';
import { branchesApi, ordersApi, inventoryApi } from '@/services';
import { Branch, InventoryBatch, Order } from '@/types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { BRAND_ASSETS } from '@/data/cobi-content';
import { GlobalLoadingOverlay } from '@/components/common/GlobalLoadingOverlay';
import { PortalGlobalSearch } from '@/components/common/PortalGlobalSearch';
import {
  useTranslation,
  getLocalizedBranchName,
  getLocalizedProductName,
} from '@/i18n';

interface PortalShellProps {
  roleMode: 'ADMIN' | 'MANAGER' | 'STAFF';
  children: React.ReactNode;
}

interface NavGroup {
  groupLabel: string;
  items: Array<{
    label: string;
    href: string;
    icon: React.ReactNode;
    exact?: boolean;
    badgeCount?: number;
    badgeTone?: 'orange' | 'red';
  }>;
}

const FIXED_VIEWPORT_LIST_PATHS = [
  '/admin/orders',
  '/admin/inventory',
  '/admin/products',
  '/admin/b2b-rfq',
  '/admin/categories',
  '/admin/users',
  '/admin/branches',
  '/admin/payments',
  '/admin/stock-reports',
  '/manager/orders',
  '/manager/payments',
  '/manager/inventory',
  '/manager/stock-reports',
  '/manager/staff',
  '/staff/orders',
  '/staff/stock-reports',
];

const PortalShellNestedContext = React.createContext<boolean>(false);

export function PortalShell({ roleMode, children }: PortalShellProps) {
  const isNested = React.useContext(PortalShellNestedContext);
  if (isNested) {
    return <>{children}</>;
  }
  return <PortalShellInner roleMode={roleMode}>{children}</PortalShellInner>;
}

function PortalShellInner({ roleMode, children }: PortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, logout, isHydrated } = useAuthStore();
  const globalBranchId = useAdminScopeStore((s) => s.selectedBranchId);
  const setGlobalBranchId = useAdminScopeStore((s) => s.setSelectedBranchId);
  const { t, locale, setLocale } = useTranslation();
  const { payosActive } = usePayosAvailability();
  const isGlobalAdminPage = roleMode === 'ADMIN' && isAdminGlobalRoute(pathname);

  const mounted = useMounted();
  const [rawCollapsed, setIsCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? localStorage.getItem('cobi_portal_sidebar_collapsed') === 'true'
      : false
  );
  const isCollapsed = mounted ? rawCollapsed : false;
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifVisibleLimit, setNotifVisibleLimit] = useState(3);
  const [readNotifsMap, setReadNotifsMap] = useState<Record<string, string[]>>(() => {
    if (typeof window === 'undefined') return {};
    const map: Record<string, string[]> = {};
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith('cobi_portal_notif_read_')) {
          const parsed = JSON.parse(window.localStorage.getItem(key) || '[]');
          if (Array.isArray(parsed)) {
            map[key] = parsed.filter((v): v is string => typeof v === 'string');
          }
        }
      }
    } catch {
      // ignore storage errors
    }
    return map;
  });
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const notifTriggerRef = useRef<HTMLButtonElement | null>(null);
  const userMenuTriggerRef = useRef<HTMLButtonElement | null>(null);

  const notifStorageKey = user?.id
    ? `cobi_portal_notif_read_${user.id}`
    : 'cobi_portal_notif_read_guest';
  const readNotifIds = useMemo(
    () => (mounted ? readNotifsMap[notifStorageKey] ?? [] : []),
    [mounted, readNotifsMap, notifStorageKey]
  );

  const markNotifsRead = (ids: string[]) => {
    if (ids.length === 0) return;
    setReadNotifsMap((prev) => {
      const current = prev[notifStorageKey] ?? [];
      const merged = Array.from(new Set([...current, ...ids])).slice(-200);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(notifStorageKey, JSON.stringify(merged));
        } catch {
          // ignore storage quota errors
        }
      }
      return { ...prev, [notifStorageKey]: merged };
    });
  };

  useLockBodyScroll(isMobileOpen, mobileDrawerRef);

  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileOpen(false);
        menuTriggerRef.current?.focus();
        return;
      }
      if (mobileDrawerRef.current) {
        trapTabKey(mobileDrawerRef.current, e);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen]);

  useEffect(() => {
    if (!isNotifOpen && !isUserMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isNotifOpen) {
        setIsNotifOpen(false);
        notifTriggerRef.current?.focus();
      }
      if (isUserMenuOpen) {
        setIsUserMenuOpen(false);
        userMenuTriggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isNotifOpen, isUserMenuOpen]);

  const isFixedViewportListPage = useMemo(
    () =>
      FIXED_VIEWPORT_LIST_PATHS.some(
        (p) => pathname === p || pathname.startsWith(`${p}/`)
      ),
    [pathname]
  );

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('cobi_portal_sidebar_collapsed', String(next));
      }
      return next;
    });
  };

  const { data: liveBranches = [] } = useQuery<Branch[]>({
    queryKey: ['branches', locale],
    queryFn: () => branchesApi.getBranches(locale),
    enabled: Boolean(isHydrated && user && roleMode === 'ADMIN'),
    staleTime: 5 * 60 * 1000,
  });

  // Realtime polling for sidebar badges & notification bell (every 15 seconds)
  const { data: liveOrders = [] } = useQuery<Order[]>({
    queryKey: ['portal-shell-orders', roleMode, user?.branchId || 'ALL'],
    queryFn: () =>
      ordersApi.getAll(
        roleMode === 'STAFF' && user?.branchId
          ? { branchId: user.branchId }
          : undefined
      ),
    enabled: Boolean(isHydrated && user),
    refetchInterval: 15000,
  });

  const { data: liveBatches = [] } = useQuery<InventoryBatch[]>({
    queryKey: ['portal-shell-batches', roleMode],
    queryFn: () => inventoryApi.getBatches(),
    enabled: Boolean(isHydrated && user && roleMode !== 'STAFF'),
    refetchInterval: 30000,
  });

  useRealtimeEvent(
    [
      REALTIME_EVENTS.ORDER_CREATED,
      REALTIME_EVENTS.ORDER_UPDATED,
      REALTIME_EVENTS.INVENTORY_UPDATED,
    ],
    () => {
      queryClient.invalidateQueries({ queryKey: ['portal-shell-orders'] });
      queryClient.invalidateQueries({ queryKey: ['portal-shell-batches'] });
    },
    { enabled: Boolean(isHydrated && user) }
  );

  const quickConfirmMutation = useMutation({
    mutationFn: (orderId: string) => ordersApi.updateStatus(orderId, 'CONFIRMED'),
    onSuccess: (updated) => {
      markNotifsRead([`order:${updated.id}`]);
      queryClient.invalidateQueries({ queryKey: ['portal-shell-orders'] });
      queryClient.invalidateQueries({ queryKey: ['portal-orders'] });
      toast.success(
        locale === 'en'
          ? `Confirmed order ${updated.orderCode}`
          : `Đã xác nhận đơn ${updated.orderCode}`
      );
    },
    onError: () => {
      toast.error(
        locale === 'en'
          ? 'Unable to confirm order from notification.'
          : 'Không thể xác nhận đơn hàng từ thông báo.'
      );
    },
  });

  useTrackGlobalLoading(quickConfirmMutation.isPending);

  const pendingOrders = useMemo(
    () => liveOrders.filter((o) => o.status === 'PENDING'),
    [liveOrders]
  );

  const expiringSoonBatches = useMemo(
    () => liveBatches.filter((b) => isBatchExpiringWithinHours(b.expiresAt, 48)),
    [liveBatches]
  );

  const notifications = useMemo(() => {
    const orderItems = pendingOrders.map((o) => ({
      notifId: `order:${o.id}`,
      type: 'ORDER' as const,
      id: o.id,
      ref: o.orderCode || o.id,
      title:
        locale === 'en'
          ? `New Pending Order ${o.orderCode}`
          : `Đơn mới chờ duyệt ${o.orderCode}`,
      subtitle: `${o.shippingAddress?.recipientName || '—'} • ${formatCurrencyVND(
        o.totalAmount,
        locale
      )}`,
      href: buildPortalOrderLink(roleMode, o.orderCode || o.id),
      isRead: readNotifIds.includes(`order:${o.id}`),
    }));

    const batchItems = expiringSoonBatches.map((b) => ({
      notifId: `batch:${b.id}`,
      type: 'BATCH' as const,
      id: b.id,
      ref: b.batchCode || b.id,
      title:
        locale === 'en'
          ? `FEFO Alert: ${b.batchCode}`
          : `Lô cận date: ${b.batchCode}`,
      subtitle: `${
        b.product ? getLocalizedProductName(b.product, locale) : b.productId
      } (${b.quantity} ${locale === 'en' ? 'left' : 'cái'})`,
      href: buildPortalBatchLink(roleMode, b.batchCode || b.id),
      isRead: readNotifIds.includes(`batch:${b.id}`),
    }));

    return [...orderItems, ...batchItems];
  }, [pendingOrders, expiringSoonBatches, locale, roleMode, readNotifIds]);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.isRead),
    [notifications]
  );

  const pendingOrdersCount = pendingOrders.length;
  const expiringSoonBatchesCount = expiringSoonBatches.length;
  const totalNotifCount = notifications.length;
  const unreadNotifCount = unreadNotifications.length;
  const visibleNotifications = notifications.slice(0, notifVisibleLimit);
  const remainingNotifCount = Math.max(
    0,
    notifications.length - visibleNotifications.length
  );

  const handleLogout = () => {
    logout();
    toast.success(
      locale === 'en' ? 'Signed out of Cobi Bread Portal' : 'Đã đăng xuất khỏi hệ thống quản trị'
    );
    router.push('/login');
  };

  const navGroups: NavGroup[] = useMemo(() => {
    if (roleMode === 'ADMIN') {
      return [
        {
          groupLabel: locale === 'en' ? 'Monitoring & Operations' : 'Giám Sát & Vận Hành',
          items: [
            {
              label: locale === 'en' ? 'Overview Dashboard' : 'Tổng Quan Hệ Thống',
              href: '/admin',
              icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
              exact: true,
            },
            {
              label: locale === 'en' ? 'Orders' : 'Đơn Hàng',
              href: '/admin/orders',
              icon: <ClipboardList className="w-4 h-4 shrink-0" />,
              badgeCount: pendingOrdersCount,
              badgeTone: 'orange',
            },
            {
              label: t.vietQr.navAdminPayments,
              href: '/admin/payments',
              icon: <QrCode className="w-4 h-4 shrink-0" />,
            },
            {
              label: locale === 'en' ? 'FEFO Inventory' : 'Kho Lô FEFO',
              href: '/admin/inventory',
              icon: <Boxes className="w-4 h-4 shrink-0" />,
              badgeCount: expiringSoonBatchesCount,
              badgeTone: 'red',
            },
            {
              label: locale === 'en' ? 'Near-Expiry Discount' : 'Giảm Giá Cận Date',
              href: '/admin/near-expiry-discount',
              icon: <Percent className="w-4 h-4 shrink-0" />,
            },
            {
              label: locale === 'en' ? 'B2B Requests' : 'Yêu Cầu B2B',
              href: '/admin/b2b-rfq',
              icon: <Briefcase className="w-4 h-4 shrink-0" />,
            },
            {
              label: locale === 'en' ? 'Stock Reports' : 'Báo Cáo Tồn Kho',
              href: '/admin/stock-reports',
              icon: <ClipboardCheck className="w-4 h-4 shrink-0" />,
            },
          ],
        },
        {
          groupLabel: locale === 'en' ? 'Catalog & Organization' : 'Danh Mục & Tổ Chức',
          items: [
            {
              label: locale === 'en' ? 'Products' : 'Sản Phẩm Bánh',
              href: '/admin/products',
              icon: <Package className="w-4 h-4 shrink-0" />,
            },
            {
              label: locale === 'en' ? 'Categories' : 'Danh Mục',
              href: '/admin/categories',
              icon: <Layers className="w-4 h-4 shrink-0" />,
            },
            {
              label: locale === 'en' ? '5 Branches' : '5 Chi Nhánh',
              href: '/admin/branches',
              icon: <Store className="w-4 h-4 shrink-0" />,
            },
            {
              label: locale === 'en' ? 'Users & Roles' : 'Tài Khoản & Phân Quyền',
              href: '/admin/users',
              icon: <Users className="w-4 h-4 shrink-0" />,
            },
          ],
        },
      ];
    }

    if (roleMode === 'STAFF') {
      return [
        {
          groupLabel: t.staffPortal.navGroupMain,
          items: [
            {
              label: t.staffPortal.navPos,
              href: '/staff',
              icon: <ShoppingCart className="w-4 h-4 shrink-0" />,
              exact: true,
            },
            {
              label: t.staffPortal.navReports,
              href: '/staff/reports',
              icon: <BarChart3 className="w-4 h-4 shrink-0" />,
            },
            {
              label: t.staffPortal.navStockReports,
              href: '/staff/stock-reports',
              icon: <ClipboardCheck className="w-4 h-4 shrink-0" />,
            },
            {
              label: t.staffPortal.navOrders,
              href: '/staff/orders',
              icon: <ClipboardList className="w-4 h-4 shrink-0" />,
              badgeCount: pendingOrdersCount,
              badgeTone: 'orange',
            },
          ],
        },
      ];
    }

    return [
      {
        groupLabel: locale === 'en' ? 'Branch Operations' : 'Vận Hành Chi Nhánh',
        items: [
          {
            label: locale === 'en' ? 'Branch Dashboard' : 'Tổng Quan Chi Nhánh',
            href: '/manager',
            icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
            exact: true,
          },
          {
            label: locale === 'en' ? 'Branch Orders' : 'Xử Lý Đơn Hàng',
            href: '/manager/orders',
            icon: <ClipboardList className="w-4 h-4 shrink-0" />,
            badgeCount: pendingOrdersCount,
            badgeTone: 'orange',
          },
          ...(!payosActive
            ? [
                {
                  label: t.vietQr.navManagerPayments,
                  href: '/manager/payments',
                  icon: <QrCode className="w-4 h-4 shrink-0" />,
                },
              ]
            : []),
          {
            label: locale === 'en' ? 'FEFO Batch Stock' : 'Kho Lô Hàng FEFO',
            href: '/manager/inventory',
            icon: <Boxes className="w-4 h-4 shrink-0" />,
            badgeCount: expiringSoonBatchesCount,
            badgeTone: 'red',
          },
          {
            label: locale === 'en' ? 'Near-Expiry Discount' : 'Giảm Giá Cận Date',
            href: '/manager/near-expiry-discount',
            icon: <Percent className="w-4 h-4 shrink-0" />,
          },
          {
            label: locale === 'en' ? 'Staff Stock Reports' : 'Báo Tồn Nhân Viên',
            href: '/manager/stock-reports',
            icon: <ClipboardCheck className="w-4 h-4 shrink-0" />,
          },
          {
            label: t.staffPortal.managerStaffNav,
            href: '/manager/staff',
            icon: <Users className="w-4 h-4 shrink-0" />,
          },
        ],
      },
      {
        groupLabel: locale === 'en' ? 'Analytics & Export' : 'Báo Cáo & Xuất Dữ Liệu',
        items: [
          {
            label: locale === 'en' ? 'Performance & CSV' : 'Báo Cáo & Xuất CSV',
            href: '/manager/reports',
            icon: <FileSpreadsheet className="w-4 h-4 shrink-0" />,
          },
        ],
      },
    ];
  }, [roleMode, locale, t, pendingOrdersCount, expiringSoonBatchesCount, payosActive]);

  // Dynamic Breadcrumb calculation
  const breadcrumbs = useMemo(() => {
    const base =
      roleMode === 'ADMIN'
        ? { label: 'HQ Admin Portal', href: '/admin' }
        : roleMode === 'STAFF'
        ? { label: locale === 'en' ? 'Staff POS Portal' : 'Cổng Nhân Viên', href: '/staff' }
        : { label: 'Branch Manager Portal', href: '/manager' };

    const activeItem = navGroups
      .flatMap((g) => g.items)
      .find((item) =>
        item.exact ? pathname === item.href : pathname.startsWith(item.href)
      );

    if (!activeItem || activeItem.href === base.href) {
      return [
        base,
        {
          label:
            roleMode === 'STAFF'
              ? t.staffPortal.navPos
              : locale === 'en'
              ? 'Overview Dashboard'
              : 'Bảng Điều Khiển Tổng Quan',
          href: base.href,
        },
      ];
    }

    return [base, { label: activeItem.label, href: activeItem.href }];
  }, [roleMode, navGroups, pathname, locale, t]);

  const isItemActive = (item: { href: string; exact?: boolean }) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  const renderSidebarContent = (mobile = false) => {
    const compact = !mobile && isCollapsed;

    return (
      <div className="flex flex-col h-full bg-[#1C1410] text-[#FAF7F2] select-none">
        {/* Top Brand Area */}
        <div
          className={`h-16 px-3.5 border-b border-white/10 flex items-center ${
            compact ? 'justify-center' : 'justify-between'
          }`}
        >
          <Link
            href={roleMode === 'ADMIN' ? '/admin' : roleMode === 'STAFF' ? '/staff' : '/manager'}
            onClick={() => mobile && setIsMobileOpen(false)}
            className="flex items-center gap-2.5"
          >
            <div className="h-9 w-9 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 shadow-xs">
              <img
                src={BRAND_ASSETS.logo}
                alt="COBI BREAD"
                className="h-full w-full object-contain"
              />
            </div>
            {!compact && (
              <div className="flex flex-col">
                <span className="text-sm font-bold tracking-wide text-white whitespace-nowrap leading-tight">
                  COBI BREAD
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#F37021] whitespace-nowrap leading-tight mt-0.5">
                  {roleMode === 'ADMIN'
                    ? locale === 'en'
                      ? 'HQ ADMIN PORTAL'
                      : 'QUẢN TRỊ HỆ THỐNG'
                    : roleMode === 'STAFF'
                    ? t.staffPortal.portalName
                    : locale === 'en'
                    ? 'BRANCH PORTAL'
                    : 'QUẢN LÝ CHI NHÁNH'}
                </span>
              </div>
            )}
          </Link>

          {mobile && (
            <button
              type="button"
              onClick={() => {
                setIsMobileOpen(false);
                menuTriggerRef.current?.focus();
              }}
              aria-label={locale === 'en' ? 'Close sidebar' : 'Đóng thanh điều hướng'}
              className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Global Branch Scope Selector (Admin) or Read-Only Assigned Branch (Manager/Staff) */}
        {!compact && roleMode === 'ADMIN' && (
          <div className="px-3 pt-3 pb-2 border-b border-white/10 space-y-1.5">
            <p className="px-0.5 text-[10px] font-bold uppercase tracking-widest text-stone-400">
              {locale === 'en' ? 'Branch Scope' : 'Phạm vi chi nhánh'}
            </p>
            <div className={isGlobalAdminPage ? 'opacity-65' : undefined}>
              <Select
                value={mounted ? globalBranchId : 'ALL'}
                onValueChange={(val) => setGlobalBranchId(val)}
              >
                <SelectTrigger
                  aria-label={locale === 'en' ? 'Global branch scope' : 'Chọn phạm vi chi nhánh'}
                  className="h-9 bg-white/8 border-white/15 text-white hover:bg-white/12 focus:border-[#F37021] text-xs"
                >
                  <SelectValue
                    placeholder={locale === 'en' ? 'All branches' : 'Tất cả chi nhánh'}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">
                    {locale === 'en' ? 'All branches' : 'Tất cả chi nhánh'}
                  </SelectItem>
                  {liveBranches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {getLocalizedBranchName(b, locale)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {isGlobalAdminPage && (
              <p className="px-0.5 text-[10px] text-stone-400 leading-snug">
                {locale === 'en'
                  ? 'This page applies system-wide.'
                  : 'Trang này áp dụng toàn hệ thống.'}
              </p>
            )}
          </div>
        )}

        {!compact && roleMode !== 'ADMIN' && user?.branch && (
          <div className="px-3 pt-3 pb-2 border-b border-white/10">
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1">
              {locale === 'en' ? 'Assigned Branch' : 'Chi nhánh trực thuộc'}
            </p>
            <p className="text-xs font-semibold text-white truncate">
              {getLocalizedBranchName(user.branch, locale)}
            </p>
          </div>
        )}

        {/* Navigation Groups */}
        <div className="portal-thin-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain py-4 px-3 space-y-6">
          {navGroups.map((group, gIdx) => (
            <div key={gIdx} className="space-y-1.5">
              {!compact && (
                <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-stone-400">
                  {group.groupLabel}
                </p>
              )}

              <div className="space-y-1">
                {group.items.map((item) => {
                  const active = isItemActive(item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => mobile && setIsMobileOpen(false)}
                      title={compact ? item.label : undefined}
                      className={`group relative flex items-center ${
                        compact ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2.5'
                      } rounded-xl text-xs font-semibold transition-all ${
                        active
                          ? 'bg-[#F37021] text-white shadow-sm shadow-[#F37021]/30'
                          : 'text-stone-300 hover:text-white hover:bg-white/8'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {item.icon}
                        {!compact && <span className="truncate">{item.label}</span>}
                      </div>

                      {item.badgeCount !== undefined && item.badgeCount > 0 && (
                        <span
                          className={`${
                            compact
                              ? 'absolute -top-1 -right-1 w-4 h-4 text-[9px] flex items-center justify-center'
                              : 'px-2 py-0.5 text-[10px]'
                          } rounded-full font-semibold tabular-nums ${
                            active
                              ? 'bg-white text-[#231812]'
                              : item.badgeTone === 'red'
                              ? 'bg-red-500 text-white'
                              : 'bg-[#F37021] text-white'
                          }`}
                        >
                          {item.badgeCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Storefront Shortcut & Collapse Toggle */}
        <div className="p-3 border-t border-white/10 space-y-2">
          <Link
            href="/"
            title={compact ? (locale === 'en' ? 'Open Storefront' : 'Xem Storefront') : undefined}
            className={`flex items-center ${
              compact ? 'justify-center p-2.5' : 'justify-between px-3 py-2.5'
            } rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-stone-200 transition-colors`}
          >
            <div className="flex items-center gap-2.5">
              <Store className="w-4 h-4 text-[#F37021] shrink-0" />
              {!compact && (
                <span>{locale === 'en' ? 'View Storefront' : 'Xem Trang Bán Hàng'}</span>
              )}
            </div>
            {!compact && <ExternalLink className="w-3.5 h-3.5 text-stone-400" />}
          </Link>

          {!mobile && (
            <button
              type="button"
              onClick={toggleCollapse}
              aria-label={
                compact
                  ? locale === 'en'
                    ? 'Expand sidebar'
                    : 'Mở rộng thanh bên'
                  : locale === 'en'
                  ? 'Collapse sidebar'
                  : 'Thu gọn thanh bên'
              }
              className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-[11px] font-semibold text-stone-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            >
              {compact ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <>
                  <ChevronLeft className="w-4 h-4" />
                  <span>{locale === 'en' ? 'Collapse Sidebar' : 'Thu gọn thanh bên'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="portal-surface h-dvh overflow-hidden bg-[#F8F7F4] text-[#231812] flex">
      <a
        href="#portal-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[120] focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-orange-700 focus:shadow-lg"
      >
        {locale === 'en' ? 'Skip to main content' : 'Chuyển tới nội dung chính'}
      </a>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 h-full z-30 transition-all duration-200 ${
          isCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex overscroll-contain"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => {
              setIsMobileOpen(false);
              menuTriggerRef.current?.focus();
            }}
          />
          <div
            ref={mobileDrawerRef}
            tabIndex={-1}
            {...{ [SCROLL_LOCK_ALLOW_ATTR]: 'true' }}
            className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl overscroll-contain outline-none"
          >
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Top Header Bar */}
        <header className="relative h-16 shrink-0 bg-white/95 backdrop-blur-md border-b border-black/5 z-40 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left: Mobile Drawer Button + Dynamic Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              ref={menuTriggerRef}
              type="button"
              onClick={() => setIsMobileOpen(true)}
              aria-label={locale === 'en' ? 'Open navigation menu' : 'Mở menu điều hướng'}
              aria-expanded={isMobileOpen}
              aria-haspopup="dialog"
              className="lg:hidden p-2 rounded-xl text-stone-600 hover:bg-stone-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <nav className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              {breadcrumbs.map((bc, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={bc.href + idx}>
                    {idx > 0 && <span className="text-stone-300">/</span>}
                    {isLast ? (
                      <span className="font-bold text-[#231812] truncate">{bc.label}</span>
                    ) : (
                      <Link
                        href={bc.href}
                        className="text-stone-500 hover:text-[#F37021] font-medium truncate hidden sm:inline"
                      >
                        {bc.label}
                      </Link>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          {/* Right: Global Search + Language Switcher + Notification Bell + User Profile */}
          <div className="flex items-center gap-2 sm:gap-3">
            <PortalGlobalSearch
              roleMode={roleMode}
              branchId={user?.branchId || undefined}
            />

            {/* VI | EN Language Switcher */}
            <div
              className="inline-flex items-center bg-[#F8F7F4] rounded-xl p-0.5 border border-black/5"
              role="group"
              aria-label="Language switcher"
            >
              <button
                type="button"
                onClick={() => setLocale('vi')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  locale === 'vi'
                    ? 'bg-[#231812] text-white shadow-2xs'
                    : 'text-stone-500 hover:text-[#231812]'
                }`}
              >
                VI
              </button>
              <button
                type="button"
                onClick={() => setLocale('en')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  locale === 'en'
                    ? 'bg-[#231812] text-white shadow-2xs'
                    : 'text-stone-500 hover:text-[#231812]'
                }`}
              >
                EN
              </button>
            </div>

            {/* Notification Bell Dropdown */}
            <div className="relative">
              <button
                ref={notifTriggerRef}
                type="button"
                onClick={() => {
                  setIsNotifOpen(!isNotifOpen);
                  setNotifVisibleLimit(3);
                  setIsUserMenuOpen(false);
                }}
                aria-label={locale === 'en' ? 'Notifications' : 'Thông báo vận hành'}
                aria-expanded={isNotifOpen}
                aria-haspopup="true"
                className="relative p-2.5 rounded-xl bg-[#F8F7F4] hover:bg-orange-50/70 border border-black/5 text-stone-700 hover:text-[#F37021] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-orange-500 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                  </span>
                )}
              </button>

              {isNotifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setIsNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-black/10 shadow-2xl z-40 overflow-hidden">
                    <div className="px-4 py-3 border-b border-stone-100 flex items-center justify-between gap-2 bg-stone-50">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-stone-900 block">
                          {locale === 'en' ? 'Realtime Alerts' : 'Thông Báo Vận Hành'}
                        </span>
                        <span className="text-[11px] font-medium text-orange-700 tabular-nums">
                          {unreadNotifCount} {locale === 'en' ? 'unread' : 'chưa đọc'} /{' '}
                          {totalNotifCount} {locale === 'en' ? 'total' : 'tổng'}
                        </span>
                      </div>
                      {unreadNotifCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            markNotifsRead(unreadNotifications.map((n) => n.notifId))
                          }
                          className="text-[11px] font-medium text-orange-700 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          {locale === 'en' ? 'Mark all read' : 'Đọc tất cả'}
                        </button>
                      )}
                    </div>

                    <div className="portal-thin-scroll max-h-96 overflow-y-auto divide-y divide-stone-100 text-xs">
                      {visibleNotifications.map((n) => (
                        <div
                          key={n.notifId}
                          className={`p-3.5 transition-colors ${
                            n.isRead
                              ? 'bg-white hover:bg-stone-50'
                              : 'bg-orange-50/35 hover:bg-orange-50/60'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                n.type === 'ORDER'
                                  ? 'bg-orange-100 text-orange-600'
                                  : 'bg-red-100 text-red-600'
                              }`}
                            >
                              {n.type === 'ORDER' ? (
                                <Clock className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <Link
                                href={n.href}
                                onClick={() => {
                                  markNotifsRead([n.notifId]);
                                  setIsNotifOpen(false);
                                }}
                                className="block group"
                              >
                                <p
                                  className={`flex items-center gap-1.5 truncate group-hover:text-orange-700 ${
                                    n.isRead
                                      ? 'font-medium text-stone-700'
                                      : 'font-semibold text-stone-900'
                                  }`}
                                >
                                  {!n.isRead && (
                                    <span
                                      className="h-1.5 w-1.5 rounded-full bg-orange-500 shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span className="truncate">{n.title}</span>
                                </p>
                                <p className="text-[11px] text-stone-500 truncate mt-0.5 tabular-nums">
                                  {n.subtitle}
                                </p>
                              </Link>

                              <div className="flex items-center gap-2 pt-0.5">
                                {n.type === 'ORDER' && roleMode !== 'STAFF' && (
                                  <button
                                    type="button"
                                    disabled={quickConfirmMutation.isPending}
                                    onClick={() => quickConfirmMutation.mutate(n.id)}
                                    className="rounded-md bg-orange-50 border border-orange-200 px-2 py-0.5 text-[11px] font-medium text-orange-700 hover:bg-orange-100 transition cursor-pointer disabled:opacity-50"
                                  >
                                    {locale === 'en' ? 'Confirm' : 'Xác nhận đơn'}
                                  </button>
                                )}
                                <Link
                                  href={n.href}
                                  onClick={() => {
                                    markNotifsRead([n.notifId]);
                                    setIsNotifOpen(false);
                                  }}
                                  className="rounded-md px-2 py-0.5 text-[11px] font-medium text-stone-600 hover:bg-stone-100 hover:text-stone-900 transition"
                                >
                                  {n.type === 'ORDER'
                                    ? locale === 'en'
                                      ? 'Open order'
                                      : 'Mở đơn'
                                    : locale === 'en'
                                    ? 'View batch'
                                    : 'Xem lô'}
                                </Link>
                                {!n.isRead && (
                                  <button
                                    type="button"
                                    onClick={() => markNotifsRead([n.notifId])}
                                    className="ml-auto text-[11px] text-stone-600 hover:text-stone-900 cursor-pointer"
                                  >
                                    {locale === 'en' ? 'Mark read' : 'Đã đọc'}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}

                      {totalNotifCount === 0 && (
                        <div className="p-8 text-center text-stone-600">
                          {locale === 'en'
                            ? 'All orders & FEFO batches are healthy.'
                            : 'Không có đơn chờ hay lô hàng cận date.'}
                        </div>
                      )}
                    </div>

                    {remainingNotifCount > 0 && (
                      <div className="border-t border-stone-100 bg-stone-50 p-2">
                        <button
                          type="button"
                          onClick={() => setNotifVisibleLimit(totalNotifCount)}
                          className="w-full rounded-xl py-1.5 text-xs font-medium text-orange-700 hover:bg-orange-50 transition cursor-pointer"
                        >
                          {locale === 'en'
                            ? `Show more (${remainingNotifCount} left)`
                            : `Xem thêm (${remainingNotifCount} mục)`}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                ref={userMenuTriggerRef}
                type="button"
                onClick={() => {
                  setIsUserMenuOpen(!isUserMenuOpen);
                  setIsNotifOpen(false);
                }}
                aria-label={locale === 'en' ? 'Account menu' : 'Menu tài khoản'}
                aria-expanded={isUserMenuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl bg-[#F8F7F4] hover:bg-stone-200/60 border border-black/5 transition-colors cursor-pointer"
              >
                <div className="w-7 h-7 rounded-lg bg-[#231812] text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {user?.fullName ? user.fullName.charAt(0).toUpperCase() : 'U'}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-bold text-[#231812] leading-tight truncate max-w-[140px]">
                    {user?.fullName || 'Portal User'}
                  </p>
                  <p className="text-[10px] font-semibold text-[#F37021] uppercase leading-tight">
                    {user?.role === 'ADMIN'
                      ? 'HQ ADMIN'
                      : user?.role === 'STAFF'
                      ? t.roles.STAFF
                      : 'MANAGER'}
                  </p>
                </div>
              </button>

              {isUserMenuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setIsUserMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white border border-black/10 shadow-2xl z-40 py-2 text-xs">
                    <div className="px-4 py-2.5 border-b border-stone-100 space-y-1">
                      <p className="font-bold text-[#231812] truncate">{user?.fullName}</p>
                      <p className="text-stone-500 truncate">{user?.email}</p>
                      <div className="flex items-center gap-1.5 pt-1">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-50 text-[#F37021] font-bold text-[10px]">
                          {user?.role === 'ADMIN' ? (
                            <ShieldCheck className="w-3 h-3" />
                          ) : (
                            <Building2 className="w-3 h-3" />
                          )}
                          {user?.role}
                        </span>
                        {user?.branch && (
                          <span className="text-[10px] font-semibold text-stone-600 truncate">
                            • {getLocalizedBranchName(user.branch, locale)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="py-1">
                      <Link
                        href="/"
                        onClick={() => setIsUserMenuOpen(false)}
                        className="px-4 py-2 hover:bg-stone-50 flex items-center gap-2.5 text-stone-700 font-medium"
                      >
                        <Store className="w-4 h-4 text-[#F37021]" />
                        <span>
                          {locale === 'en' ? 'Back to Storefront' : 'Về Trang Chủ Bán Hàng'}
                        </span>
                      </Link>
                    </div>

                    <div className="pt-1 border-t border-stone-100">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full px-4 py-2 hover:bg-red-50 flex items-center gap-2.5 text-red-600 font-bold cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>{locale === 'en' ? 'Sign Out' : 'Đăng Xuất'}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Content Container */}
        <main
          id="portal-main-content"
          tabIndex={-1}
          {...(!isFixedViewportListPage
            ? { [SCROLL_LOCK_TARGET_ATTR]: 'portal-main' }
            : {})}
          className={
            isFixedViewportListPage
              ? 'flex-1 min-h-0 w-full overflow-hidden flex flex-col'
              : 'flex-1 min-h-0 w-full overflow-y-auto overscroll-contain'
          }
        >
          <div
            className={
              isFixedViewportListPage
                ? 'flex-1 min-h-0 max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-5 flex flex-col'
                : 'max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8'
            }
          >
            <PortalShellNestedContext.Provider value={true}>
              {children}
            </PortalShellNestedContext.Provider>
          </div>
        </main>
      </div>
      <GlobalLoadingOverlay />
    </div>
  );
}
