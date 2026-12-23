'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';
import {
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Package,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { inventoryApi, productsApi, staffApi } from '@/services';
import { useAuthStore } from '@/stores';
import { getLocalizedBranchName, getLocalizedProductName, useTranslation } from '@/i18n';
import {
  EmptyState,
  FilterPills,
  PortalDialog,
  PortalPageHeader,
  PortalSheet,
  RoleBadge,
} from '@/components/common';
import { Separator } from '@/components/ui/separator';
const PackingSlipPrintSheet = dynamic(
  () =>
    import('@/components/admin/PackingSlipPrintSheet').then(
      (m) => m.PackingSlipPrintSheet
    ),
  { ssr: false }
);
import {
  addPosCartItem,
  updatePosCartItemQty,
  type PosCartItem,
} from '@/utils/posCart';
import { formatCurrencyVND, formatDateTime, formatNumber } from '@/utils/format';
import { getOrderMoneyBreakdown } from '@/utils/orderBreakdown';
import { resolveProductPricing } from '@/utils/b2bPricing';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { SEARCH_DEBOUNCE_MS, useDebounce } from '@/hooks/useDebounce';
import type { Order, PosPaymentMethod, Product } from '@/types';

type StockFilter = 'ALL' | 'IN_STOCK' | 'FRESH' | 'FROZEN';

export function StaffPosView() {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const branchId = user?.branchId || '';

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim().toLowerCase(), SEARCH_DEBOUNCE_MS);
  const [filter, setFilter] = useState<StockFilter>('IN_STOCK');
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('CASH');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountInput, setDiscountInput] = useState('');
  const [note, setNote] = useState('');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const { data: productsData, isLoading: loadingProducts } = useQuery({
    queryKey: ['staff-pos-products', branchId, locale],
    queryFn: () =>
      productsApi.getAll({
        limit: 100,
        lang: locale,
        branchId: branchId || undefined,
      }),
    staleTime: 30_000,
  });

  const {
    data: availabilitySnapshot,
    isLoading: loadingStock,
    isFetching: refreshingStock,
    refetch: refetchStock,
  } = useQuery({
    queryKey: ['staff-pos-availability', branchId, locale],
    queryFn: () => inventoryApi.getBranchAvailabilitySnapshot(branchId, locale),
    enabled: Boolean(branchId),
    staleTime: 10_000,
  });

  useRealtimeEvent(
    [
      REALTIME_EVENTS.INVENTORY_UPDATED,
      REALTIME_EVENTS.PRODUCT_UPDATED,
      REALTIME_EVENTS.BRANCH_UPDATED,
    ],
    () => {
      queryClient.invalidateQueries({ queryKey: ['staff-pos-availability'] });
      queryClient.invalidateQueries({ queryKey: ['staff-pos-products'] });
    }
  );

  const availabilityMap = useMemo(
    () => availabilitySnapshot?.availabilityMap ?? {},
    [availabilitySnapshot]
  );

  const products = useMemo(() => {
    const raw = productsData?.data ?? [];
    return raw.filter((p) => p.isActive !== false);
  }, [productsData]);

  const filteredProducts = useMemo(() => {
    const q = debouncedSearch;
    return products
      .filter((product) => {
        const qty = Number(availabilityMap[product.id] ?? 0);
        if (filter === 'IN_STOCK' && qty <= 0) return false;
        if (filter === 'FRESH' && product.storageType !== 'FRESH') return false;
        if (filter === 'FROZEN' && product.storageType !== 'FROZEN') return false;
        if (!q) return true;
        const localized = getLocalizedProductName(product, locale).toLowerCase();
        return (
          localized.includes(q) ||
          product.name.toLowerCase().includes(q) ||
          (product.nameEn || '').toLowerCase().includes(q) ||
          product.sku.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const qa = Number(availabilityMap[a.id] ?? 0);
        const qb = Number(availabilityMap[b.id] ?? 0);
        if ((qa > 0) !== (qb > 0)) return qb - qa;
        return a.name.localeCompare(b.name);
      });
  }, [products, availabilityMap, filter, debouncedSearch, locale]);

  const cartQtyByProduct = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of cart) {
      map[item.productId] = item.quantity;
    }
    return map;
  }, [cart]);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const discountAmount = useMemo(() => {
    const parsed = Number(discountInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.min(Math.floor(parsed), subtotal);
  }, [discountInput, subtotal]);

  const totalAmount = Math.max(0, subtotal - discountAmount);
  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const handleAddProduct = (product: Product) => {
    const availableQty = Number(availabilityMap[product.id] ?? 0);
    const pricing = resolveProductPricing(product, null);
    const result = addPosCartItem(cart, {
      productId: product.id,
      name: product.name,
      nameEn: product.nameEn,
      sku: product.sku,
      image: product.images?.[0],
      unitPrice: pricing.displayPrice,
      availableQty,
    });

    if (result.status === 'OUT_OF_STOCK') {
      toast.error(t.staffPortal.posOutOfStockToast);
      return;
    }
    if (result.status === 'MAX_REACHED') {
      toast.warning(`${t.staffPortal.posMaxStockToast} (${availableQty})`);
      return;
    }
    setCart(result.items);
  };

  const handleUpdateQty = (productId: string, nextQty: number) => {
    const availableQty = Number(availabilityMap[productId] ?? 0);
    const result = updatePosCartItemQty(cart, productId, nextQty, availableQty);
    if (result.clamped) {
      toast.warning(`${t.staffPortal.posMaxStockToast} (${availableQty})`);
    }
    setCart(result.items);
  };

  const handleRemoveItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const createPosMutation = useMutation({
    mutationFn: () =>
      staffApi.createPosOrder({
        branchId: branchId || undefined,
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
        paymentMethod,
        discountAmount: discountAmount > 0 ? discountAmount : undefined,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        note: note.trim() || undefined,
      }),
    onSuccess: (createdOrder) => {
      toast.success(
        `${t.staffPortal.posSuccessToast} ${createdOrder.orderCode || createdOrder.id}`
      );
      setReceiptOrder(createdOrder);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountInput('');
      setNote('');
      setMobileCartOpen(false);
      queryClient.invalidateQueries({ queryKey: ['staff-pos-availability'] });
      queryClient.invalidateQueries({ queryKey: ['staff-sales-report'] });
      queryClient.invalidateQueries({ queryKey: ['portal-orders'] });
    },
    onError: (err: unknown) => {
      const apiMsg = (err as { response?: { data?: { message?: string | string[] } } })
        ?.response?.data?.message;
      const msg = Array.isArray(apiMsg) ? apiMsg[0] : apiMsg;
      toast.error(
        msg ||
          (locale === 'en'
            ? 'Failed to create POS order. Please check branch stock.'
            : 'Không thể tạo đơn POS. Vui lòng kiểm tra lại tồn kho chi nhánh.')
      );
      queryClient.invalidateQueries({ queryKey: ['staff-pos-availability'] });
    },
  });

  useTrackGlobalLoading(createPosMutation.isPending);

  const handlePrintReceipt = () => {
    if (!receiptOrder || typeof window === 'undefined') return;
    document.body.classList.add('cobi-printing-slip');
    const cleanup = () => {
      document.body.classList.remove('cobi-printing-slip');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1500);
  };

  const branchDisplayName = user?.branch
    ? getLocalizedBranchName(user.branch, locale)
    : availabilitySnapshot?.branchName ||
      (locale === 'en' ? 'Assigned Branch' : 'Chi nhánh trực thuộc');

  const receiptBreakdown = receiptOrder
    ? getOrderMoneyBreakdown({
        items: receiptOrder.items,
        subtotal: receiptOrder.subtotal,
        shippingFee: receiptOrder.shippingFee ?? 0,
        discountAmount: receiptOrder.discountAmount,
        totalAmount: receiptOrder.totalAmount,
      })
    : null;

  const renderCartFields = (mode: 'desktop' | 'mobile') => {
    const isMobile = mode === 'mobile';
    const prefix = `pos-${mode}`;
    const iconBtnCls = isMobile
      ? 'min-w-11 min-h-11 rounded-xl touch-manipulation'
      : 'w-8 h-8 rounded-lg';
    const qtyInputCls = isMobile ? 'w-14 h-11 rounded-xl text-sm' : 'w-11 h-8 rounded-lg text-xs';
    const fieldCls = isMobile
      ? 'w-full h-11 px-3 rounded-xl border border-stone-200 text-sm text-[var(--foreground)] focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/35 focus:border-orange-500'
      : 'w-full h-9 px-3 rounded-xl border border-stone-200 text-xs text-[var(--foreground)] focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/35 focus:border-orange-500';
    const labelCls = isMobile
      ? 'block text-xs font-semibold text-stone-600 mb-1'
      : 'block text-[11px] font-semibold text-stone-600 mb-1';
    const payBtnBase = isMobile ? 'min-h-11 touch-manipulation' : 'h-10';

    return (
      <>
        {cart.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50/80 p-6 text-center text-xs text-stone-600 leading-relaxed">
            {t.staffPortal.posCartEmpty}
          </div>
        ) : (
          <div
            className={
              isMobile
                ? 'space-y-2.5'
                : 'portal-thin-scroll space-y-2.5 max-h-[260px] overflow-y-auto pr-1'
            }
          >
            {cart.map((item) => {
              const availableQty = Number(availabilityMap[item.productId] ?? 0);
              const label =
                locale === 'en' && item.nameEn ? item.nameEn : item.name;
              return (
                <div
                  key={`${mode}-${item.productId}`}
                  className={
                    isMobile
                      ? 'rounded-xl border border-stone-200/80 bg-stone-50/80 p-3 space-y-2.5'
                      : 'rounded-xl border border-stone-200/80 bg-stone-50/80 p-3 flex items-center justify-between gap-2.5'
                  }
                >
                  <div className={isMobile ? 'flex items-start justify-between gap-2' : 'min-w-0 flex-1'}>
                    <div className="min-w-0">
                      <p
                        className={
                          isMobile
                            ? 'text-sm font-semibold text-[var(--foreground)] leading-snug'
                            : 'text-xs font-semibold text-[var(--foreground)] truncate'
                        }
                      >
                        {label}
                      </p>
                      <p className="text-[11px] text-stone-600 tabular-nums mt-0.5">
                        {formatCurrencyVND(item.unitPrice, locale)} × {item.quantity}{' '}
                        <span className="text-stone-500">
                          ({t.staffPortal.posInStock} {availableQty})
                        </span>
                      </p>
                    </div>
                    {isMobile && (
                      <button
                        type="button"
                        aria-label={locale === 'en' ? `Remove ${label}` : `Xóa ${label}`}
                        onClick={() => handleRemoveItem(item.productId)}
                        className={`${iconBtnCls} text-stone-500 hover:text-rose-600 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/35 flex items-center justify-center cursor-pointer shrink-0`}
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className={isMobile ? 'flex items-center justify-between gap-2' : 'flex items-center gap-1 shrink-0'}>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={
                          locale === 'en'
                            ? `Decrease quantity of ${label}`
                            : `Giảm số lượng ${label}`
                        }
                        onClick={() => handleUpdateQty(item.productId, item.quantity - 1)}
                        className={`${iconBtnCls} bg-white border border-stone-200 flex items-center justify-center text-stone-700 hover:border-orange-500 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/35 cursor-pointer`}
                      >
                        <Minus className={isMobile ? 'w-4 h-4' : 'w-3.5 h-3.5'} aria-hidden="true" />
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={Math.max(1, availableQty)}
                        value={item.quantity}
                        aria-label={
                          locale === 'en'
                            ? `Quantity of ${label}`
                            : `Số lượng ${label}`
                        }
                        onChange={(e) =>
                          handleUpdateQty(item.productId, Number(e.target.value))
                        }
                        className={`${qtyInputCls} border border-stone-200 bg-white text-center font-semibold text-[var(--foreground)] tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/35 focus:border-orange-500`}
                      />
                      <button
                        type="button"
                        aria-label={
                          locale === 'en'
                            ? `Increase quantity of ${label}`
                            : `Tăng số lượng ${label}`
                        }
                        disabled={item.quantity >= availableQty}
                        onClick={() => handleUpdateQty(item.productId, item.quantity + 1)}
                        className={`${iconBtnCls} bg-white border border-stone-200 flex items-center justify-center text-stone-700 hover:border-orange-500 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/35 disabled:opacity-40 cursor-pointer`}
                      >
                        <Plus className={isMobile ? 'w-4 h-4' : 'w-3.5 h-3.5'} aria-hidden="true" />
                      </button>
                    </div>
                    {isMobile ? (
                      <span className="text-sm font-semibold text-[var(--foreground)] tabular-nums">
                        {formatCurrencyVND(item.unitPrice * item.quantity, locale)}
                      </span>
                    ) : (
                      <button
                        type="button"
                        aria-label={locale === 'en' ? `Remove ${label}` : `Xóa ${label}`}
                        onClick={() => handleRemoveItem(item.productId)}
                        className={`${iconBtnCls} text-stone-500 hover:text-rose-600 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/35 flex items-center justify-center cursor-pointer`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div
          className={
            isMobile
              ? 'grid grid-cols-1 gap-3 pt-2 border-t border-stone-100'
              : 'grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-stone-100'
          }
        >
          <div>
            <label htmlFor={`${prefix}-customer-name`} className={labelCls}>
              {t.staffPortal.posCustomerName}
            </label>
            <input
              id={`${prefix}-customer-name`}
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={t.staffPortal.posCustomerNamePlaceholder}
              className={fieldCls}
            />
          </div>
          <div>
            <label htmlFor={`${prefix}-customer-phone`} className={labelCls}>
              {t.staffPortal.posCustomerPhone}
            </label>
            <input
              id={`${prefix}-customer-phone`}
              type="tel"
              inputMode="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="09xx xxx xxx"
              className={fieldCls}
            />
          </div>
          <div>
            <label htmlFor={`${prefix}-discount`} className={labelCls}>
              {t.staffPortal.posDiscountLabel}
            </label>
            <input
              id={`${prefix}-discount`}
              type="number"
              inputMode="numeric"
              min={0}
              max={subtotal}
              step={1000}
              value={discountInput}
              onChange={(e) => setDiscountInput(e.target.value)}
              placeholder="0"
              className={`${fieldCls} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor={`${prefix}-note`} className={labelCls}>
              {t.staffPortal.posNoteLabel}
            </label>
            <input
              id={`${prefix}-note`}
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.staffPortal.posNotePlaceholder}
              className={fieldCls}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <p className={labelCls}>{t.staffPortal.posPaymentLabel}</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={paymentMethod === 'CASH'}
              onClick={() => setPaymentMethod('CASH')}
              className={`${payBtnBase} px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/35 cursor-pointer ${
                paymentMethod === 'CASH'
                  ? 'bg-orange-50 border-orange-500 text-[var(--foreground)]'
                  : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
              }`}
            >
              <Banknote className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.staffPortal.posPaymentCash}</span>
            </button>
            <button
              type="button"
              aria-pressed={paymentMethod === 'BANK_TRANSFER'}
              onClick={() => setPaymentMethod('BANK_TRANSFER')}
              className={`${payBtnBase} px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/35 cursor-pointer ${
                paymentMethod === 'BANK_TRANSFER'
                  ? 'bg-orange-50 border-orange-500 text-[var(--foreground)]'
                  : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
              }`}
            >
              <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.staffPortal.posPaymentBank}</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-stone-50 border border-stone-200/70 p-3.5 space-y-1.5 text-xs">
          <div className="flex justify-between text-stone-600">
            <span>{t.staffPortal.posSubtotal}</span>
            <span className="font-semibold tabular-nums">
              {formatCurrencyVND(subtotal, locale)}
            </span>
          </div>
          {discountAmount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>{t.staffPortal.posDiscountLabel}</span>
              <span className="font-semibold tabular-nums">
                -{formatCurrencyVND(discountAmount, locale)}
              </span>
            </div>
          )}
          {!isMobile && (
            <div className="flex justify-between items-baseline pt-2 border-t border-stone-200 text-sm font-bold text-[var(--foreground)]">
              <span>{t.staffPortal.posTotal}</span>
              <span className="text-lg text-orange-700 tabular-nums">
                {formatCurrencyVND(totalAmount, locale)}
              </span>
            </div>
          )}
        </div>
      </>
    );
  };

  return (
    <div className="space-y-4">
      <PortalPageHeader
        compact
        badge={t.staffPortal.posBadge}
        badgeExtra={
          <div className="flex items-center gap-2 flex-wrap">
            <RoleBadge role="STAFF" compact hideIcon />
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-700 text-[11px] font-semibold">
              {branchDisplayName}
            </span>
          </div>
        }
        title={t.staffPortal.posTitle}
        description={t.staffPortal.posDesc}
        icon={<ShoppingBag className="w-5 h-5" />}
        rightSlot={
          <button
            type="button"
            onClick={() => refetchStock()}
            disabled={refreshingStock}
            className="h-10 px-3.5 rounded-xl bg-white border border-stone-200 text-xs font-bold text-stone-700 hover:border-[#F37021] hover:text-[#F37021] transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingStock ? 'animate-spin' : ''}`} />
            <span>{locale === 'en' ? 'Refresh Stock' : 'Làm mới tồn'}</span>
          </button>
        }
      />

      {!branchId ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm font-medium text-amber-900">
          {locale === 'en'
            ? 'Your staff account is not assigned to a branch yet. Please contact an administrator.'
            : 'Tài khoản nhân viên chưa được gán chi nhánh. Vui lòng liên hệ quản trị viên.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start min-w-0">
          {/* Left: Product Catalog with Live Branch Stock */}
          <div className="xl:col-span-7 2xl:col-span-8 min-w-0 space-y-3 pb-28 xl:pb-0">
            <div className="bg-white rounded-2xl border border-black/5 p-3.5 shadow-2xs flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between min-w-0">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.staffPortal.posSearchPlaceholder}
                  aria-label={t.staffPortal.posSearchPlaceholder}
                  className="w-full h-11 sm:h-10 pl-9 pr-3 rounded-xl border border-stone-200 bg-stone-50/80 text-sm text-[var(--foreground)] focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/35 focus:border-orange-500 focus:bg-white transition-colors"
                />
              </div>

              <FilterPills<StockFilter>
                value={filter}
                onChange={setFilter}
                items={[
                  {
                    id: 'IN_STOCK',
                    label: locale === 'en' ? 'In Stock' : 'Còn hàng',
                    count: products.filter((p) => Number(availabilityMap[p.id] ?? 0) > 0).length,
                  },
                  {
                    id: 'ALL',
                    label: locale === 'en' ? 'All' : 'Tất cả',
                    count: products.length,
                  },
                  {
                    id: 'FRESH',
                    label: locale === 'en' ? 'Fresh' : 'Bánh tươi',
                    count: products.filter((p) => p.storageType === 'FRESH').length,
                  },
                  {
                    id: 'FROZEN',
                    label: locale === 'en' ? 'Frozen' : 'Đông lạnh',
                    count: products.filter((p) => p.storageType === 'FROZEN').length,
                  },
                ]}
              />
            </div>

            {loadingProducts || loadingStock ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-36 rounded-2xl bg-white border border-black/5 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-black/5 p-8">
                <EmptyState
                  icon={<Package className="w-8 h-8" />}
                  title={
                    locale === 'en'
                      ? 'No matching branch products'
                      : 'Không tìm thấy sản phẩm phù hợp'
                  }
                  description={
                    locale === 'en'
                      ? 'Try switching to "All" or clearing the search keyword.'
                      : 'Thử chuyển bộ lọc sang "Tất cả" hoặc xóa từ khóa tìm kiếm.'
                  }
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredProducts.map((product) => {
                  const availableQty = Number(availabilityMap[product.id] ?? 0);
                  const isOut = availableQty <= 0;
                  const isLow = availableQty > 0 && availableQty <= 5;
                  const inCartQty = cartQtyByProduct[product.id] ?? 0;
                  const displayName = getLocalizedProductName(product, locale);
                  const thumb = product.images?.[0];
                  const pricing = resolveProductPricing(product, null);

                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={isOut}
                      onClick={() => handleAddProduct(product)}
                      className={`group text-left rounded-2xl border p-3.5 transition-all flex flex-col justify-between gap-3 ${
                        isOut
                          ? 'bg-stone-50 border-stone-200/80 opacity-60 cursor-not-allowed'
                          : inCartQty > 0
                          ? 'bg-orange-50/40 border-[#F37021] shadow-sm cursor-pointer'
                          : 'bg-white border-black/5 hover:border-[#F37021]/60 hover:shadow-md cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-14 h-14 rounded-xl bg-[#FAF7F2] border border-stone-200/70 overflow-hidden shrink-0 flex items-center justify-center">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thumb}
                              alt={displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className="w-5 h-5 text-stone-400" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-1.5">
                            <p className="text-xs sm:text-sm font-bold text-[#231812] line-clamp-2 leading-snug">
                              {displayName}
                            </p>
                            {inCartQty > 0 && (
                              <span className="shrink-0 min-w-5 h-5 px-1.5 rounded-full bg-[#F37021] text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                                {inCartQty}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono text-stone-400 mt-0.5 truncate">
                            {product.sku}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
                        <div className="min-w-0">
                          <span className="text-sm font-bold text-[var(--foreground)] tabular-nums">
                            {formatCurrencyVND(pricing.displayPrice, locale)}
                          </span>
                          {pricing.isNearExpiry && (
                            <div className="flex items-center gap-1 flex-wrap mt-0.5">
                              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-semibold tabular-nums">
                                {locale === 'en'
                                  ? `Near-expiry -${pricing.discountPercent}%`
                                  : `Cận date -${pricing.discountPercent}%`}
                              </span>
                              {pricing.showRetailStrikethrough && (
                                <span className="text-[10px] text-stone-400 line-through tabular-nums">
                                  {formatCurrencyVND(pricing.originalPrice, locale)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {isOut ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                            {t.staffPortal.posOutOfStock}
                          </span>
                        ) : isLow ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold tabular-nums">
                            {t.staffPortal.posLowStock} {formatNumber(availableQty)}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold tabular-nums">
                            {t.staffPortal.posInStock} {formatNumber(availableQty)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Sticky Counter POS Cart & Checkout (Desktop) */}
          <div className="hidden xl:block xl:col-span-5 2xl:col-span-4 xl:sticky xl:top-4">
            <div className="bg-white rounded-2xl border border-black/5 shadow-sm overflow-hidden flex flex-col">
              <div className="px-5 py-4 bg-[var(--espresso)] text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-orange-400" aria-hidden="true" />
                  <h2 className="text-sm font-semibold tracking-tight">
                    {t.staffPortal.posCartTitle}
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-semibold tabular-nums">
                  {formatNumber(totalItems)} {locale === 'en' ? 'items' : 'món'}
                </span>
              </div>

              <div className="p-4 space-y-4">
                {renderCartFields('desktop')}
                <button
                  type="button"
                  disabled={cart.length === 0 || createPosMutation.isPending}
                  onClick={() => createPosMutation.mutate()}
                  className="w-full h-11 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/45 inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {createPosMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>{t.staffPortal.posSubmittingBtn}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>{t.staffPortal.posCheckoutBtn}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Sticky Cart Summary Bar (< xl, below header z-40 & overlay z-50) */}
          <div className="fixed inset-x-0 bottom-0 z-30 xl:hidden border-t border-stone-200 bg-white/95 backdrop-blur-md px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgba(35,24,18,0.18)]">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-stone-600 tabular-nums">
                  {formatNumber(totalItems)} {locale === 'en' ? 'items' : 'món'}
                </p>
                <p className="text-base font-bold text-orange-700 tabular-nums truncate">
                  {formatCurrencyVND(totalAmount, locale)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileCartOpen(true)}
                className="min-h-11 shrink-0 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 text-xs sm:text-sm font-semibold text-white shadow-sm inline-flex items-center gap-2 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/45 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.staffPortal.posOpenCartBtn}</span>
                {totalItems > 0 && (
                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-white text-orange-700 text-[11px] font-semibold inline-flex items-center justify-center tabular-nums">
                    {formatNumber(totalItems)}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Mobile Counter Cart Bottom Sheet (< xl) */}
          <PortalSheet
            open={mobileCartOpen}
            onOpenChange={setMobileCartOpen}
            side="bottom"
            title={t.staffPortal.posCartTitle}
            description={`${formatNumber(totalItems)} ${locale === 'en' ? 'items' : 'món'} • ${formatCurrencyVND(totalAmount, locale)}`}
            isPending={createPosMutation.isPending}
            footer={
              <div className="w-full space-y-2.5">
                <div className="flex items-baseline justify-between text-sm font-bold text-[var(--foreground)]">
                  <span>{t.staffPortal.posTotal}</span>
                  <span className="text-lg text-orange-700 tabular-nums">
                    {formatCurrencyVND(totalAmount, locale)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={cart.length === 0 || createPosMutation.isPending}
                  onClick={() => createPosMutation.mutate()}
                  className="w-full min-h-12 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/45 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {createPosMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>{t.staffPortal.posSubmittingBtn}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>{t.staffPortal.posCheckoutBtn}</span>
                    </>
                  )}
                </button>
              </div>
            }
          >
            <div className="space-y-4">{renderCartFields('mobile')}</div>
          </PortalSheet>
        </div>
      )}

      {/* Printable Sheet (Hidden on screen, visible on window.print) */}
      {receiptOrder && <PackingSlipPrintSheet order={receiptOrder} />}

      {/* Receipt Modal (flat shadcn receipt anatomy) */}
      <PortalDialog
        open={Boolean(receiptOrder)}
        onOpenChange={(open) => {
          if (!open) setReceiptOrder(null);
        }}
        title={t.staffPortal.posReceiptTitle}
        description={
          receiptOrder
            ? `${receiptOrder.orderCode} • ${formatDateTime(receiptOrder.createdAt, locale)}`
            : undefined
        }
        maxWidth="lg"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={handlePrintReceipt}
              className="h-9 px-4 rounded-xl border border-stone-200 bg-white text-xs font-bold text-[#231812] hover:bg-stone-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.staffPortal.posReceiptPrint}</span>
            </button>
            <button
              type="button"
              onClick={() => setReceiptOrder(null)}
              className="h-9 px-4 rounded-xl bg-[#F37021] hover:bg-[#D95D14] text-white text-xs font-bold cursor-pointer"
            >
              {t.staffPortal.posReceiptNewSale}
            </button>
          </div>
        }
      >
        {receiptOrder && receiptBreakdown && (
          <div className="space-y-4 text-xs sm:text-sm">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <div>
                <dt className="text-stone-500">{locale === 'en' ? 'Order Code' : 'Mã đơn'}</dt>
                <dd className="font-mono font-bold text-[#231812]">{receiptOrder.orderCode}</dd>
              </div>
              <div className="text-right">
                <dt className="text-stone-500">{locale === 'en' ? 'Payment' : 'Thanh toán'}</dt>
                <dd className="font-semibold text-emerald-700">
                  {receiptOrder.paymentMethod === 'CASH'
                    ? t.staffPortal.posPaymentCash
                    : t.staffPortal.posPaymentBank}
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">{locale === 'en' ? 'Branch' : 'Chi nhánh'}</dt>
                <dd className="font-semibold text-[#231812]">{branchDisplayName}</dd>
              </div>
              <div className="text-right">
                <dt className="text-stone-500">{locale === 'en' ? 'Customer' : 'Khách hàng'}</dt>
                <dd className="font-semibold text-[#231812]">
                  {receiptOrder.customerName ||
                    (locale === 'en' ? 'Walk-in Guest' : 'Khách lẻ tại quầy')}
                  {receiptOrder.customerPhone ? ` • ${receiptOrder.customerPhone}` : ''}
                </dd>
              </div>
            </dl>

            <Separator />

            <table className="w-full text-left text-xs">
              <thead className="text-[11px] font-semibold text-stone-500 border-b border-stone-200">
                <tr>
                  <th className="py-2 pr-2">{locale === 'en' ? 'Item' : 'Sản phẩm'}</th>
                  <th className="py-2 px-2 text-center">{locale === 'en' ? 'Qty' : 'SL'}</th>
                  <th className="py-2 pl-2 text-right">{locale === 'en' ? 'Amount' : 'Thành tiền'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {(receiptOrder.items || []).map((item, idx) => (
                  <tr key={item.id || `${item.productId}-${idx}`}>
                    <td className="py-2.5 pr-2 font-medium text-[#231812]">
                      {item.product
                        ? getLocalizedProductName(item.product, locale)
                        : item.productId}
                    </td>
                    <td className="py-2.5 px-2 text-center font-semibold tabular-nums">
                      {formatNumber(item.quantity)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-semibold tabular-nums">
                      {formatCurrencyVND(
                        Number(item.unitPrice || 0) * Number(item.quantity || 0),
                        locale
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <Separator />

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-stone-600">
                <span>{t.staffPortal.posSubtotal}</span>
                <span className="font-semibold tabular-nums">
                  {formatCurrencyVND(receiptBreakdown.itemsSubtotal, locale)}
                </span>
              </div>
              {receiptBreakdown.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>{t.staffPortal.posDiscountLabel}</span>
                  <span className="font-semibold tabular-nums">
                    -{formatCurrencyVND(receiptBreakdown.discount, locale)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 text-sm font-bold text-[#231812]">
                <span>{t.staffPortal.posTotal}</span>
                <span className="text-[#F37021] tabular-nums">
                  {formatCurrencyVND(receiptBreakdown.totalAmount, locale)}
                </span>
              </div>
            </div>
          </div>
        )}
      </PortalDialog>
    </div>
  );
}

export default StaffPosView;
