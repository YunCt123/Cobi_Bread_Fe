'use client';

import { useMounted } from '@/hooks/useMounted';
import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  X,
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  AlertTriangle,
  ArrowRight,
  MapPin,
} from 'lucide-react';
import { useCartStore } from '@/stores/cart.store';
import { useAuthStore } from '@/stores/auth.store';
import { useBranchStore } from '@/stores/branch.store';
import { inventoryApi } from '@/services/inventoryService';
import { ordersApi } from '@/services/orderService';
import { formatVND, getStorageBadge } from '@/components/storefront/ProductCard';
import { BRAND_ASSETS } from '@/data/cobi-content';
import {
  clampQuantityToStock,
  resolveProductStockFromSnapshot,
} from '@/utils/stock';
import { resolveCartItemPricing } from '@/utils/b2bPricing';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import {
  useTranslation,
  getLocalizedBranchName,
  getLocalizedProductName,
} from '@/i18n';

export default function CartDrawer() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const {
    items,
    isOpen,
    closeCart,
    updateQuantity,
    removeItem,
    clearCart,
    getTotalItems,
    getTotalPrice,
    hasMixedStorage,
  } = useCartStore();
  const { selectedBranch, openLocationModal } = useBranchStore();
  const { user } = useAuthStore();

  const { t, locale } = useTranslation();
  const mounted = useMounted();

  const { data: availabilitySnapshot } = useQuery({
    queryKey: ['branch-availability-snapshot', selectedBranch?.id, locale],
    queryFn: () => inventoryApi.getBranchAvailabilitySnapshot(selectedBranch!.id, locale),
    enabled: Boolean(mounted && isOpen && selectedBranch?.id && items.length > 0),
    staleTime: 20 * 1000,
  });

  const cartQuoteKey = items.map((i) => `${i.productId}:${i.quantity}`).join(',');
  const { data: cartQuote } = useQuery({
    queryKey: ['cart-drawer-quote', selectedBranch?.id, cartQuoteKey, user?.role ?? 'GUEST'],
    queryFn: () =>
      ordersApi.quote({
        branchId: selectedBranch!.id,
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        deliveryType: 'PICKUP',
      }),
    enabled: Boolean(mounted && isOpen && selectedBranch?.id && items.length > 0),
    retry: false,
    staleTime: 15 * 1000,
  });

  useRealtimeEvent(
    [REALTIME_EVENTS.INVENTORY_UPDATED, REALTIME_EVENTS.PRODUCT_UPDATED],
    () => {
      if (selectedBranch?.id) {
        queryClient.invalidateQueries({
          queryKey: ['branch-availability-snapshot', selectedBranch.id],
        });
      }
    },
    { enabled: Boolean(mounted && isOpen && selectedBranch?.id) }
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCart();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, closeCart]);

  if (!mounted || !isOpen) return null;

  const totalItems = getTotalItems();
  const totalPrice = cartQuote?.subtotal ?? getTotalPrice(user?.role);
  const isMixed = hasMixedStorage();
  const snapshotHasData = Boolean(
    selectedBranch &&
      availabilitySnapshot &&
      (Object.keys(availabilitySnapshot.availabilityMap).length > 0 ||
        availabilitySnapshot.items.length > 0)
  );
  const branchDisplayName = selectedBranch
    ? getLocalizedBranchName(selectedBranch, locale)
    : availabilitySnapshot?.branchName || '';

  const handleCheckout = () => {
    closeCart();
    router.push('/checkout');
  };

  const handleSafeQtyChange = (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      removeItem(productId);
      return;
    }

    if (snapshotHasData && availabilitySnapshot) {
      const stockInfo = resolveProductStockFromSnapshot(availabilitySnapshot, productId);
      if (!stockInfo.exists) {
        toast.error(t.stockControl.staleProductNotice);
        return;
      }
      const clamped = clampQuantityToStock(nextQty, stockInfo.availableQty);
      if (clamped.outOfStock) {
        toast.warning(t.stockControl.outOfStockAtBranch);
        return;
      }
      updateQuantity(productId, clamped.quantity);
      if (clamped.clamped) {
        toast.warning(
          `${t.stockControl.onlyRemainingPrefix} ${stockInfo.availableQty} ${t.stockControl.atBranchConnector} ${branchDisplayName}`
        );
      }
      return;
    }

    updateQuantity(productId, nextQty);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={closeCart}
      />

      {/* Drawer Panel */}
      <div className="relative w-full max-w-[100vw] sm:max-w-md bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-300">
        {/* Drawer Header */}
        <div className="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between bg-[#FAF7F2]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#231812] text-[#FAF7F2] flex items-center justify-center font-bold">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#231812] leading-tight">
                {t.cart.title}
              </h2>
              <span className="text-xs text-stone-500">
                {totalItems} {t.cart.selectedCountSuffix}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {items.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="text-[11px] font-semibold text-stone-600 hover:text-red-700 p-2 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                title={t.cart.clearAll}
              >
                {t.cart.clearAll}
              </button>
            )}
            <button
              type="button"
              onClick={closeCart}
              aria-label={t.common.close}
              className="w-10 h-10 flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-700 hover:bg-stone-200/60 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Selected Branch Bar */}
        <div className="px-4 py-2.5 bg-white border-b border-stone-100 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-[#F37021] shrink-0" />
            <span className="text-stone-600 truncate">
              {selectedBranch ? branchDisplayName : t.location.selectBranchBtn}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              closeCart();
              openLocationModal();
            }}
            className="min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#F37021] hover:bg-orange-50 shrink-0 cursor-pointer"
          >
            {selectedBranch ? t.location.changeBranchBtn : t.location.selectBranchBtn}
          </button>
        </div>

        {/* Mixed Storage Warning Alert Banner */}
        {isMixed && (
          <div className="mx-4 mt-4 p-3.5 rounded-2xl bg-orange-50 border border-orange-200 text-[#231812] text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#F37021] shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong className="block font-bold text-[#D95D14] mb-0.5">
                {t.cart.mixedTitle}
              </strong>
              {t.cart.mixedBodyPre} <strong>{t.cart.mixedFresh}</strong> {t.cart.mixedAnd}{' '}
              <strong>{t.cart.mixedFrozen}</strong>. {t.cart.mixedBodyPost}
            </div>
          </div>
        )}

        {/* Items List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 divide-y divide-stone-100">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
              <div className="w-20 h-20 rounded-3xl bg-[#FAF7F2] text-[#F37021] flex items-center justify-center border border-orange-100 shadow-2xs">
                <ShoppingBag className="w-9 h-9 stroke-[1.5]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-[#231812]">
                  {t.cart.emptyTitle}
                </h3>
                <p className="text-xs text-stone-500 max-w-xs leading-relaxed">
                  {t.cart.emptyDesc}
                </p>
              </div>
              <Link
                href="/products"
                onClick={closeCart}
                className="px-5 py-2.5 rounded-xl bg-[#F37021] hover:bg-[#D95D14] text-white font-bold text-xs shadow-md shadow-[#F37021]/20 transition-all flex items-center gap-1.5"
              >
                <span>{t.cart.exploreMenu}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            items.map((item) => {
              const storageInfo = getStorageBadge(item.storageType, locale);
              const img = item.image || BRAND_ASSETS.heroImage;
              const itemName = getLocalizedProductName(item, locale);
              const stockInfo =
                snapshotHasData && availabilitySnapshot
                  ? resolveProductStockFromSnapshot(availabilitySnapshot, item.productId)
                  : null;
              const isStale = Boolean(stockInfo && !stockInfo.exists);
              const knownMax = stockInfo && stockInfo.exists ? stockInfo.availableQty : null;
              const isOut = Boolean(stockInfo && stockInfo.exists && stockInfo.availableQty <= 0);
              const exceedsMax =
                knownMax !== null && knownMax > 0 && item.quantity > knownMax;
              const itemPricing = resolveCartItemPricing(item, user?.role);
              const quotedLines = (cartQuote?.items ?? []).filter(
                (l) => l.productId === item.productId
              );
              const quotedLineTotal =
                quotedLines.length > 0
                  ? quotedLines.reduce((s, l) => s + l.lineTotal, 0)
                  : null;
              const quotedOriginalTotal =
                quotedLines.length > 0
                  ? quotedLines.reduce((s, l) => s + l.originalUnitPrice * l.quantity, 0)
                  : null;
              const quotedNearExpiryPct =
                quotedLines.find((l) => l.discountReason === 'NEAR_EXPIRY' && l.discountPercent > 0)
                  ?.discountPercent ?? 0;

              return (
                <div key={item.productId} className="pt-4 first:pt-0 space-y-2">
                  <div className="flex gap-3.5 items-start">
                    <img
                      src={img}
                      alt={itemName}
                      className="w-18 h-18 rounded-2xl object-cover bg-stone-100 border border-stone-200 shrink-0"
                    />

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/products/${item.slug}`}
                          onClick={closeCart}
                          className="text-xs font-bold text-[#231812] hover:text-[#F37021] transition-colors line-clamp-2 leading-snug"
                        >
                          {itemName}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeItem(item.productId)}
                          className="w-9 h-9 flex items-center justify-center rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                          title={t.cart.removeItem}
                          aria-label={t.cart.removeItem}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md border ${storageInfo.className}`}
                        >
                          {storageInfo.icon}
                          <span>
                            {item.storageType === 'FRESH'
                              ? '0-10°C'
                              : item.storageType === 'FROZEN'
                              ? '-18°C'
                              : t.storage.ambientShort}
                          </span>
                        </span>
                        {item.netWeightG && (
                          <span className="text-[10px] font-mono text-stone-600">
                            {item.netWeightG}g
                          </span>
                        )}
                        {knownMax !== null && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              isOut
                                ? 'bg-red-50 text-red-700'
                                : knownMax <= 5
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {isOut
                              ? t.stockControl.outOfStock
                              : `${t.stockControl.availablePrefix} ${knownMax}`}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-1 gap-2">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-[#F37021] tabular-nums">
                            {formatVND(
                              quotedLineTotal !== null
                                ? quotedLineTotal
                                : itemPricing.displayPrice * item.quantity,
                              locale
                            )}
                          </span>
                          {quotedNearExpiryPct > 0 &&
                            quotedOriginalTotal !== null &&
                            quotedLineTotal !== null &&
                            quotedOriginalTotal > quotedLineTotal && (
                              <span className="ml-1.5 text-[10px] text-stone-400 line-through tabular-nums">
                                {formatVND(quotedOriginalTotal, locale)}
                              </span>
                            )}
                          {quotedNearExpiryPct > 0 ? (
                            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[9px] font-semibold tabular-nums">
                              {locale === 'en'
                                ? `Near-expiry -${quotedNearExpiryPct}%`
                                : `Cận date -${quotedNearExpiryPct}%`}
                            </span>
                          ) : (
                            itemPricing.isWholesale && (
                              <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-extrabold uppercase">
                                {t.b2bRevenue.wholesaleBadge}
                              </span>
                            )
                          )}
                        </div>

                        <div className="flex items-center border border-stone-200 rounded-lg bg-[#FAF7F2] overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              handleSafeQtyChange(item.productId, item.quantity - 1)
                            }
                            aria-label="Decrease quantity"
                            className="w-9 h-9 flex items-center justify-center hover:bg-stone-200 text-stone-700 transition-colors cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={knownMax !== null ? Math.max(1, knownMax) : undefined}
                            value={item.quantity}
                            disabled={isOut || isStale}
                            onChange={(e) => {
                              const parsed = Number(e.target.value);
                              if (!Number.isNaN(parsed) && parsed >= 1) {
                                handleSafeQtyChange(item.productId, parsed);
                              }
                            }}
                            aria-label="Cart item quantity"
                            className="w-9 text-center font-bold text-xs text-[#231812] bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <button
                            type="button"
                            disabled={
                              isOut ||
                              isStale ||
                              (knownMax !== null && item.quantity >= knownMax)
                            }
                            onClick={() =>
                              handleSafeQtyChange(item.productId, item.quantity + 1)
                            }
                            aria-label="Increase quantity"
                            className="w-9 h-9 flex items-center justify-center hover:bg-stone-200 disabled:opacity-40 text-stone-700 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {(isStale || isOut || exceedsMax) && (
                    <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[11px] text-red-700 flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {isStale
                          ? t.stockControl.staleProductNotice
                          : isOut
                          ? t.stockControl.outOfStockAtBranch
                          : `${t.stockControl.onlyRemainingPrefix} ${knownMax} ${t.stockControl.atBranchConnector} ${branchDisplayName}`}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          isStale || isOut
                            ? removeItem(item.productId)
                            : updateQuantity(item.productId, knownMax!)
                        }
                        className="font-bold underline shrink-0 cursor-pointer"
                      >
                        {isStale
                          ? t.stockControl.removeStaleBtn
                          : isOut
                          ? t.stockControl.removeOutOfStockBtn
                          : t.stockControl.fixQuantityBtn}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Drawer Footer & Checkout Action */}
        {items.length > 0 && (
          <div className="p-5 border-t border-stone-200 bg-[#FAF7F2] space-y-3.5">
            <div className="space-y-1.5 text-xs text-stone-600">
              <div className="flex justify-between">
                <span>
                  {t.cart.subtotalLabel} ({totalItems} {t.cart.itemsUnit})
                </span>
                <span className="font-semibold text-[#231812]">
                  {formatVND(totalPrice, locale)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>{t.cart.shippingFeeLabel}</span>
                <span className="text-emerald-700 font-medium">
                  {t.cart.shippingCalculatedNext}
                </span>
              </div>
              <div className="flex justify-between text-sm font-black text-[#231812] pt-2 border-t border-stone-200">
                <span>{t.cart.totalPayment}</span>
                <span className="text-base text-[#F37021]">
                  {formatVND(totalPrice, locale)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCheckout}
              className="w-full py-3.5 px-6 rounded-2xl bg-[#F37021] hover:bg-[#D95D14] text-white font-bold text-sm shadow-lg shadow-[#F37021]/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{t.cart.proceedToCheckout}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
