'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  PortalModal,
  PortalPageHeader,
  RoleBadge,
} from '@/components/common';
import { PackingSlipPrintSheet } from '@/components/admin/PackingSlipPrintSheet';
import {
  addPosCartItem,
  updatePosCartItemQty,
  type PosCartItem,
} from '@/utils/posCart';
import { formatCurrencyVND, formatDateTime, formatNumber } from '@/utils/format';
import { getOrderMoneyBreakdown } from '@/utils/orderBreakdown';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import type { Order, PosPaymentMethod, Product } from '@/types';

type StockFilter = 'ALL' | 'IN_STOCK' | 'FRESH' | 'FROZEN';

export function StaffPosView() {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const branchId = user?.branchId || '';

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StockFilter>('IN_STOCK');
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('CASH');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountInput, setDiscountInput] = useState('');
  const [note, setNote] = useState('');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  const { data: productsData, isLoading: loadingProducts } = useQuery({
    queryKey: ['staff-pos-products', locale],
    queryFn: () => productsApi.getAll({ limit: 100, lang: locale }),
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
    [REALTIME_EVENTS.INVENTORY_UPDATED, REALTIME_EVENTS.PRODUCT_UPDATED],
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
    const q = search.trim().toLowerCase();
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
  }, [products, availabilityMap, filter, search, locale]);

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
    const result = addPosCartItem(cart, {
      productId: product.id,
      name: product.name,
      nameEn: product.nameEn,
      sku: product.sku,
      image: product.images?.[0],
      unitPrice: Number(product.price || 0),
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

  return (
    <div className="space-y-4">
      <PortalPageHeader
        compact
        badge={t.staffPortal.posBadge}
        badgeExtra={
          <div className="flex items-center gap-2 flex-wrap">
            <RoleBadge role="STAFF" compact />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[11px] font-bold">
              <Building2 className="w-3 h-3 text-[#F37021]" />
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
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left: Product Catalog with Live Branch Stock */}
          <div className="xl:col-span-7 2xl:col-span-8 space-y-3">
            <div className="bg-white rounded-2xl border border-black/5 p-3.5 shadow-2xs flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.staffPortal.posSearchPlaceholder}
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-stone-200 bg-[#FAF7F2]/60 text-xs sm:text-sm text-[#231812] focus:outline-none focus:border-[#F37021] focus:bg-white transition-colors"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { key: 'IN_STOCK', label: locale === 'en' ? 'In Stock' : 'Còn hàng' },
                    { key: 'ALL', label: locale === 'en' ? 'All' : 'Tất cả' },
                    { key: 'FRESH', label: locale === 'en' ? 'Fresh' : 'Bánh tươi' },
                    { key: 'FROZEN', label: locale === 'en' ? 'Frozen' : 'Đông lạnh' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilter(tab.key)}
                    className={`h-9 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      filter === tab.key
                        ? 'bg-[#231812] text-white'
                        : 'bg-stone-100 text-stone-600 hover:bg-stone-200/80'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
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
                              <span className="shrink-0 min-w-5 h-5 px-1.5 rounded-full bg-[#F37021] text-white text-[10px] font-black inline-flex items-center justify-center tabular-nums">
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
                        <span className="text-sm font-black text-[#231812] tabular-nums">
                          {formatCurrencyVND(Number(product.price || 0), locale)}
                        </span>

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

          {/* Right: Sticky Counter POS Cart & Checkout */}
          <div className="xl:col-span-5 2xl:col-span-4 xl:sticky xl:top-4">
            <div className="bg-white rounded-2xl border border-black/5 shadow-sm overflow-hidden flex flex-col">
              <div className="px-5 py-4 bg-[#231812] text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#F37021]" />
                  <h2 className="text-sm font-extrabold tracking-tight">
                    {t.staffPortal.posCartTitle}
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-bold tabular-nums">
                  {formatNumber(totalItems)} {locale === 'en' ? 'items' : 'món'}
                </span>
              </div>

              <div className="p-4 space-y-4">
                {/* Cart Items List */}
                {cart.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-stone-200 bg-[#FAF7F2]/60 p-6 text-center text-xs text-stone-500 leading-relaxed">
                    {t.staffPortal.posCartEmpty}
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                    {cart.map((item) => {
                      const availableQty = Number(availabilityMap[item.productId] ?? 0);
                      const label =
                        locale === 'en' && item.nameEn ? item.nameEn : item.name;
                      return (
                        <div
                          key={item.productId}
                          className="rounded-xl border border-stone-200/80 bg-[#FAF7F2]/60 p-3 flex items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#231812] truncate">
                              {label}
                            </p>
                            <p className="text-[11px] text-stone-500 tabular-nums">
                              {formatCurrencyVND(item.unitPrice, locale)} × {item.quantity}{' '}
                              <span className="text-stone-400">
                                ({t.staffPortal.posInStock} {availableQty})
                              </span>
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() =>
                                handleUpdateQty(item.productId, item.quantity - 1)
                              }
                              className="w-7 h-7 rounded-lg bg-white border border-stone-200 flex items-center justify-center text-stone-600 hover:border-[#F37021] hover:text-[#F37021] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={Math.max(1, availableQty)}
                              value={item.quantity}
                              onChange={(e) =>
                                handleUpdateQty(item.productId, Number(e.target.value))
                              }
                              className="w-11 h-7 rounded-lg border border-stone-200 bg-white text-center text-xs font-bold text-[#231812] tabular-nums"
                            />
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              disabled={item.quantity >= availableQty}
                              onClick={() =>
                                handleUpdateQty(item.productId, item.quantity + 1)
                              }
                              className="w-7 h-7 rounded-lg bg-white border border-stone-200 flex items-center justify-center text-stone-600 hover:border-[#F37021] hover:text-[#F37021] disabled:opacity-40 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Remove item"
                              onClick={() => handleRemoveItem(item.productId)}
                              className="w-7 h-7 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Customer & Discount Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-stone-100">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      {t.staffPortal.posCustomerName}
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={t.staffPortal.posCustomerNamePlaceholder}
                      className="w-full h-9 px-3 rounded-xl border border-stone-200 text-xs text-[#231812] focus:outline-none focus:border-[#F37021]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      {t.staffPortal.posCustomerPhone}
                    </label>
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="09xx xxx xxx"
                      className="w-full h-9 px-3 rounded-xl border border-stone-200 text-xs text-[#231812] focus:outline-none focus:border-[#F37021]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      {t.staffPortal.posDiscountLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={subtotal}
                      step={1000}
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      placeholder="0"
                      className="w-full h-9 px-3 rounded-xl border border-stone-200 text-xs text-[#231812] tabular-nums focus:outline-none focus:border-[#F37021]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      {t.staffPortal.posNoteLabel}
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={t.staffPortal.posNotePlaceholder}
                      className="w-full h-9 px-3 rounded-xl border border-stone-200 text-xs text-[#231812] focus:outline-none focus:border-[#F37021]"
                    />
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-stone-600">
                    {t.staffPortal.posPaymentLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('CASH')}
                      className={`h-10 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        paymentMethod === 'CASH'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-800 shadow-2xs'
                          : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      <Banknote className="w-4 h-4" />
                      <span>{t.staffPortal.posPaymentCash}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('BANK_TRANSFER')}
                      className={`h-10 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        paymentMethod === 'BANK_TRANSFER'
                          ? 'bg-sky-50 border-sky-500 text-sky-800 shadow-2xs'
                          : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>{t.staffPortal.posPaymentBank}</span>
                    </button>
                  </div>
                </div>

                {/* Totals */}
                <div className="rounded-xl bg-[#FAF7F2] border border-stone-200/70 p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between text-stone-600">
                    <span>{t.staffPortal.posSubtotal}</span>
                    <span className="font-bold tabular-nums">
                      {formatCurrencyVND(subtotal, locale)}
                    </span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>{t.staffPortal.posDiscountLabel}</span>
                      <span className="font-bold tabular-nums">
                        -{formatCurrencyVND(discountAmount, locale)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between items-baseline pt-2 border-t border-stone-200 text-sm font-black text-[#231812]">
                    <span>{t.staffPortal.posTotal}</span>
                    <span className="text-lg text-[#F37021] tabular-nums">
                      {formatCurrencyVND(totalAmount, locale)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={cart.length === 0 || createPosMutation.isPending}
                  onClick={() => createPosMutation.mutate()}
                  className="w-full h-11 rounded-xl bg-[#F37021] hover:bg-[#D95D14] text-white text-sm font-extrabold shadow-md shadow-[#F37021]/25 transition-all inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {createPosMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t.staffPortal.posSubmittingBtn}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{t.staffPortal.posCheckoutBtn}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Sheet (Hidden on screen, visible on window.print) */}
      {receiptOrder && <PackingSlipPrintSheet order={receiptOrder} />}

      {/* Receipt Modal */}
      <PortalModal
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
        icon={<Receipt className="w-4 h-4" />}
        maxWidth="lg"
        footer={
          <div className="flex items-center justify-end gap-2.5 w-full">
            <button
              type="button"
              onClick={handlePrintReceipt}
              className="h-10 px-4 rounded-xl border border-stone-200 bg-white text-xs font-bold text-[#231812] hover:border-[#F37021] hover:text-[#F37021] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.staffPortal.posReceiptPrint}</span>
            </button>
            <button
              type="button"
              onClick={() => setReceiptOrder(null)}
              className="h-10 px-5 rounded-xl bg-[#F37021] hover:bg-[#D95D14] text-white text-xs font-bold shadow-md shadow-[#F37021]/20 cursor-pointer"
            >
              {t.staffPortal.posReceiptNewSale}
            </button>
          </div>
        }
      >
        {receiptOrder && receiptBreakdown && (
          <div className="space-y-4 text-xs sm:text-sm">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  {locale === 'en' ? 'POS Order Completed' : 'Đơn POS Đã Hoàn Tất'}
                </p>
                <p className="text-base font-mono font-black text-emerald-950">
                  {receiptOrder.orderCode}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                {receiptOrder.paymentMethod === 'CASH'
                  ? t.staffPortal.posPaymentCash
                  : t.staffPortal.posPaymentBank}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-stone-200/80 bg-[#FAF7F2]/60 p-3.5 text-xs">
              <div>
                <p className="text-stone-400 font-semibold">
                  {locale === 'en' ? 'Branch' : 'Chi nhánh'}
                </p>
                <p className="font-bold text-[#231812]">{branchDisplayName}</p>
              </div>
              <div>
                <p className="text-stone-400 font-semibold">
                  {locale === 'en' ? 'Customer' : 'Khách hàng'}
                </p>
                <p className="font-bold text-[#231812]">
                  {receiptOrder.customerName ||
                    (locale === 'en' ? 'Walk-in Guest' : 'Khách lẻ tại quầy')}
                  {receiptOrder.customerPhone ? ` • ${receiptOrder.customerPhone}` : ''}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-stone-200 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8F7F4] text-[11px] font-bold uppercase text-stone-500 border-b border-stone-200">
                  <tr>
                    <th className="px-3 py-2.5">{locale === 'en' ? 'Item' : 'Sản phẩm'}</th>
                    <th className="px-3 py-2.5 text-center">{locale === 'en' ? 'Qty' : 'SL'}</th>
                    <th className="px-3 py-2.5 text-right">{locale === 'en' ? 'Amount' : 'Thành tiền'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {(receiptOrder.items || []).map((item, idx) => (
                    <tr key={item.id || `${item.productId}-${idx}`}>
                      <td className="px-3 py-2.5 font-semibold text-[#231812]">
                        {item.product
                          ? getLocalizedProductName(item.product, locale)
                          : item.productId}
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold tabular-nums">
                        {formatNumber(item.quantity)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                        {formatCurrencyVND(
                          Number(item.unitPrice || 0) * Number(item.quantity || 0),
                          locale
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl bg-[#FAF7F2] border border-stone-200/80 p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between text-stone-600">
                <span>{t.staffPortal.posSubtotal}</span>
                <span className="font-bold tabular-nums">
                  {formatCurrencyVND(receiptBreakdown.itemsSubtotal, locale)}
                </span>
              </div>
              {receiptBreakdown.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>{t.staffPortal.posDiscountLabel}</span>
                  <span className="font-bold tabular-nums">
                    -{formatCurrencyVND(receiptBreakdown.discount, locale)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 border-t border-stone-200 text-sm font-black text-[#231812]">
                <span>{t.staffPortal.posTotal}</span>
                <span className="text-[#F37021] tabular-nums">
                  {formatCurrencyVND(receiptBreakdown.totalAmount, locale)}
                </span>
              </div>
            </div>
          </div>
        )}
      </PortalModal>
    </div>
  );
}

export default StaffPosView;
