'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ClipboardList,
  Loader2,
  Package,
  Search,
  User as UserIcon,
} from 'lucide-react';
import { PortalDialog } from '@/components/common/PortalDialog';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ordersApi, productsApi, usersApi } from '@/services';
import { SEARCH_DEBOUNCE_MS, useDebounce } from '@/hooks/useDebounce';
import { formatCurrencyVND } from '@/utils/format';
import {
  buildPortalBatchLink,
  buildPortalOrderLink,
  buildPortalProductLink,
  buildPortalUserLink,
  type PortalRoleMode,
} from '@/utils/portalDeepLinks';
import {
  getGlobalSearchCapabilities,
  getNextSearchResultIndex,
} from '@/utils/portalGlobalSearch';
import { getLocalizedProductName, useTranslation } from '@/i18n';

interface GlobalSearchResultItem {
  key: string;
  group: 'ORDERS' | 'PRODUCTS' | 'USERS';
  title: string;
  subtitle: string;
  href: string;
  orderStatus?: string;
  amount?: number;
}

export interface PortalGlobalSearchProps {
  roleMode: PortalRoleMode;
  branchId?: string;
}

export function PortalGlobalSearch({ roleMode, branchId }: PortalGlobalSearchProps) {
  const router = useRouter();
  const { t, locale } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const debouncedQuery = useDebounce(query.trim(), SEARCH_DEBOUNCE_MS);
  const capabilities = useMemo(() => getGlobalSearchCapabilities(roleMode), [roleMode]);
  const canSearch = open && debouncedQuery.length >= 2;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (e.defaultPrevented) return;
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const { data: ordersRes, isFetching: loadingOrders } = useQuery({
    queryKey: ['portal-global-search-orders', roleMode, branchId || 'ALL', debouncedQuery],
    queryFn: () =>
      ordersApi.getAllPaged({
        search: debouncedQuery,
        page: 1,
        limit: 5,
        branchId: roleMode === 'STAFF' && branchId ? branchId : undefined,
      }),
    enabled: canSearch && capabilities.orders,
    staleTime: 15_000,
  });

  const { data: productsRes, isFetching: loadingProducts } = useQuery({
    queryKey: ['portal-global-search-products', roleMode, debouncedQuery, locale],
    queryFn: () =>
      roleMode === 'ADMIN'
        ? productsApi.getAdminAll({ search: debouncedQuery, page: 1, limit: 5, lang: locale })
        : productsApi.getAll({ search: debouncedQuery, page: 1, limit: 5, lang: locale }),
    enabled: canSearch && capabilities.products,
    staleTime: 30_000,
  });

  const { data: usersRes, isFetching: loadingUsers } = useQuery({
    queryKey: ['portal-global-search-users', debouncedQuery],
    queryFn: () =>
      usersApi.getAllPaged({
        search: debouncedQuery,
        page: 1,
        limit: 5,
      }),
    enabled: canSearch && capabilities.users,
    staleTime: 30_000,
  });

  const isSearching = loadingOrders || loadingProducts || loadingUsers;

  const flatResults = useMemo<GlobalSearchResultItem[]>(() => {
    if (!canSearch) return [];
    const items: GlobalSearchResultItem[] = [];

    for (const o of ordersRes?.data ?? []) {
      const ref = o.orderCode || o.id;
      items.push({
        key: `order:${o.id}`,
        group: 'ORDERS',
        title: ref,
        subtitle: `${o.shippingAddress?.recipientName || o.customerName || '—'}${
          o.shippingAddress?.phone ? ` · ${o.shippingAddress.phone}` : ''
        }`,
        href: buildPortalOrderLink(roleMode, ref),
        orderStatus: o.status,
        amount: o.totalAmount,
      });
    }

    for (const p of productsRes?.data ?? []) {
      const ref = p.sku || p.id;
      items.push({
        key: `product:${p.id}`,
        group: 'PRODUCTS',
        title: getLocalizedProductName(p, locale),
        subtitle: p.sku,
        href:
          roleMode === 'ADMIN'
            ? buildPortalProductLink(ref)
            : buildPortalBatchLink(roleMode, ref),
        amount: p.price,
      });
    }

    for (const u of usersRes?.data ?? []) {
      const ref = u.email || u.fullName;
      items.push({
        key: `user:${u.id}`,
        group: 'USERS',
        title: u.fullName,
        subtitle: `${u.email}${u.phone ? ` · ${u.phone}` : ''}`,
        href: buildPortalUserLink(ref),
      });
    }

    return items;
  }, [canSearch, ordersRes, productsRes, usersRes, roleMode, locale]);

  const safeActiveIndex =
    flatResults.length === 0 ? -1 : Math.min(activeIndex, flatResults.length - 1);

  const navigateTo = (item: GlobalSearchResultItem) => {
    setOpen(false);
    setQuery('');
    setActiveIndex(0);
    router.push(item.href);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(getNextSearchResultIndex(safeActiveIndex, flatResults.length, 'down'));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(getNextSearchResultIndex(safeActiveIndex, flatResults.length, 'up'));
    } else if (e.key === 'Enter' && safeActiveIndex >= 0 && flatResults[safeActiveIndex]) {
      e.preventDefault();
      navigateTo(flatResults[safeActiveIndex]);
    }
  };

  const groups: Array<{
    id: GlobalSearchResultItem['group'];
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'ORDERS',
      label: locale === 'en' ? 'Orders' : 'Đơn hàng',
      icon: <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    {
      id: 'PRODUCTS',
      label: locale === 'en' ? 'Products' : 'Sản phẩm',
      icon: <Package className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    {
      id: 'USERS',
      label: locale === 'en' ? 'Customers & Users' : 'Khách hàng & Tài khoản',
      icon: <UserIcon className="w-3.5 h-3.5" aria-hidden="true" />,
    },
  ];

  let runningIdx = -1;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={
          locale === 'en' ? 'Open global search (Ctrl+K)' : 'Mở tìm kiếm toàn cục (Ctrl+K)'
        }
        className="inline-flex h-9 items-center gap-2 rounded-xl border border-black/5 bg-stone-100/80 px-2.5 sm:px-3 text-xs text-stone-600 hover:border-orange-300 hover:bg-orange-50/60 hover:text-orange-700 transition-colors cursor-pointer"
      >
        <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden md:inline whitespace-nowrap">
          {locale === 'en' ? 'Quick search…' : 'Tìm nhanh…'}
        </span>
        <kbd className="hidden md:inline-flex items-center rounded border border-stone-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-semibold text-stone-500">
          Ctrl&nbsp;K
        </kbd>
      </button>

      <PortalDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setQuery('');
            setActiveIndex(0);
          }
        }}
        title={locale === 'en' ? 'Global Portal Search' : 'Tìm kiếm nhanh toàn hệ thống'}
        description={
          locale === 'en'
            ? 'Search orders, products, or customers. Use ↑↓ arrows and Enter to jump.'
            : 'Tìm mã đơn hàng, sản phẩm hoặc khách hàng. Dùng ↑↓ và Enter để mở nhanh.'
        }
        maxWidth="lg"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              autoComplete="off"
              spellCheck={false}
              aria-label={locale === 'en' ? 'Search query' : 'Từ khóa tìm kiếm'}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder={
                roleMode === 'STAFF'
                  ? locale === 'en'
                    ? 'Order code, customer name or phone…'
                    : 'Mã đơn, tên hoặc SĐT khách…'
                  : locale === 'en'
                  ? 'Order code, SKU, product or email…'
                  : 'Mã đơn, SKU, tên bánh hoặc email…'
              }
              className="w-full h-11 pl-9 pr-10 rounded-xl border border-stone-200 bg-stone-50/70 text-sm text-[var(--foreground)] focus:outline-none focus:bg-white focus:border-orange-500 focus-visible:ring-2 focus-visible:ring-orange-500/35"
            />
            {isSearching && (
              <Loader2
                className="w-4 h-4 text-orange-600 animate-spin absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            )}
          </div>

          <div className="portal-thin-scroll max-h-80 overflow-y-auto space-y-3">
            {query.trim().length < 2 ? (
              <p className="py-6 text-center text-xs text-stone-600">
                {locale === 'en'
                  ? 'Type at least 2 characters to search across the portal.'
                  : 'Nhập tối thiểu 2 ký tự để tìm nhanh trong hệ thống.'}
              </p>
            ) : !isSearching && flatResults.length === 0 ? (
              <p className="py-6 text-center text-xs text-stone-600">
                {locale === 'en'
                  ? `No matches found for "${debouncedQuery}".`
                  : `Không tìm thấy kết quả phù hợp cho "${debouncedQuery}".`}
              </p>
            ) : (
              groups.map((group) => {
                const groupItems = flatResults.filter((i) => i.group === group.id);
                if (groupItems.length === 0) return null;
                return (
                  <div key={group.id} className="space-y-1">
                    <p className="px-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      {group.icon}
                      <span>{group.label}</span>
                    </p>
                    <ul className="space-y-0.5" role="listbox" aria-label={group.label}>
                      {groupItems.map((item) => {
                        runningIdx += 1;
                        const isActive = runningIdx === safeActiveIndex;
                        const thisIdx = runningIdx;
                        return (
                          <li key={item.key} role="option" aria-selected={isActive}>
                            <button
                              type="button"
                              onMouseEnter={() => setActiveIndex(thisIdx)}
                              onClick={() => navigateTo(item)}
                              className={`w-full rounded-xl px-3 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                                isActive
                                  ? 'bg-orange-50 text-orange-900'
                                  : 'hover:bg-stone-50 text-[var(--foreground)]'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">{item.title}</p>
                                <p className="text-[11px] text-stone-600 truncate">
                                  {item.subtitle}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {item.orderStatus && (
                                  <StatusBadge
                                    variant="order"
                                    value={item.orderStatus}
                                    className="px-2 py-0.5 text-[10px]"
                                    label={
                                      t.ordersPage.statuses[
                                        item.orderStatus as keyof typeof t.ordersPage.statuses
                                      ] ?? item.orderStatus
                                    }
                                  />
                                )}
                                {typeof item.amount === 'number' && (
                                  <span className="text-xs font-semibold tabular-nums text-orange-700">
                                    {formatCurrencyVND(item.amount, locale)}
                                  </span>
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </PortalDialog>
    </>
  );
}
