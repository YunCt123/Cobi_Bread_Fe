'use client';

import React from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  Thermometer,
  Snowflake,
  Sun,
  Scale,
  Plus,
  Ban,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { Product, StorageType } from '@/types';
import { useCartStore } from '@/stores/cart.store';
import { useAuthStore } from '@/stores/auth.store';
import { useMounted } from '@/hooks/useMounted';
import { BRAND_ASSETS } from '@/data/cobi-content';
import { formatCurrencyVND } from '@/utils/format';
import { canAddProductToCart } from '@/utils/stock';
import { resolveProductPricing } from '@/utils/b2bPricing';
import {
  useTranslation,
  Locale,
  getLocalizedProductName,
  getLocalizedProductDescription,
  getLocalizedCategoryName,
} from '@/i18n';
import { vi } from '@/i18n/vi';
import { en } from '@/i18n/en';

interface ProductCardProps {
  product: Product;
  onAddToCart?: (product: Product) => void;
  availableQty?: number | null;
  branchName?: string | null;
}

export function formatVND(amount?: number | string | null, locale: Locale = 'vi'): string {
  return formatCurrencyVND(amount, locale);
}

export function getStorageBadge(storageType: StorageType, locale: Locale = 'vi') {
  const dict = locale === 'en' ? en.storage : vi.storage;

  switch (storageType) {
    case 'FRESH':
      return {
        label: dict.freshFull,
        shortLabel: dict.freshShort,
        className: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
        icon: <Thermometer className="w-3 h-3 text-emerald-600" />,
      };
    case 'FROZEN':
      return {
        label: dict.frozenFull,
        shortLabel: dict.frozenShort,
        className: 'bg-cyan-50 text-cyan-800 border-cyan-200/80',
        icon: <Snowflake className="w-3 h-3 text-cyan-600" />,
      };
    case 'AMBIENT':
    default:
      return {
        label: dict.ambientFull,
        shortLabel: dict.ambientShort,
        className: 'bg-amber-50 text-amber-900 border-amber-200/80',
        icon: <Sun className="w-3 h-3 text-amber-600" />,
      };
  }
}

export default function ProductCard({
  product,
  onAddToCart,
  availableQty,
  branchName,
}: ProductCardProps) {
  const mounted = useMounted();
  const { user } = useAuthStore();
  const { items, addItem } = useCartStore();
  const { t, locale } = useTranslation();
  const pricing = resolveProductPricing(product, mounted ? user?.role : null);

  const storageInfo = getStorageBadge(product.storageType, locale);

  const primaryImage =
    product.images && product.images.length > 0
      ? product.images[0]
      : BRAND_ASSETS.heroImage;

  const categoryName = getLocalizedCategoryName(product.category, locale);
  const productTitle = getLocalizedProductName(product, locale);
  const productDesc = getLocalizedProductDescription(product, locale);

  const hasBranchStock = typeof availableQty === 'number';
  const isOutOfStock = hasBranchStock && availableQty <= 0;
  const isLowStock = hasBranchStock && availableQty > 0 && availableQty <= 5;
  const qtyInCart = items.find((item) => item.productId === product.id)?.quantity ?? 0;

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const guard = canAddProductToCart(qtyInCart, 1, availableQty);
    if (!guard.allowed) {
      if (guard.reason === 'OUT_OF_STOCK') {
        toast.warning(t.stockControl.outOfStockAtBranch);
      } else {
        const msg = branchName
          ? `${t.stockControl.onlyRemainingPrefix} ${guard.maxAllowed} ${t.stockControl.atBranchConnector} ${branchName}`
          : `${t.stockControl.maxStockWarningPrefix} ${guard.maxAllowed} ${t.stockControl.maxStockWarningSuffix}`;
        toast.warning(msg);
      }
      return;
    }

    if (onAddToCart) {
      onAddToCart(product);
    } else {
      addItem(product, 1);
      toast.success(
        `${t.productDetail.addedToastPrefix} 1 ${t.productDetail.addedToastMid} ${productTitle} ${t.productDetail.addedToastSuffix}`
      );
    }
  };

  return (
    <div
      className={`group relative bg-white rounded-3xl border transition-all duration-300 flex flex-col justify-between overflow-hidden ${
        isOutOfStock
          ? 'border-stone-200/80 opacity-85'
          : 'border-stone-200/80 hover:border-[#F37021]/60 hover:shadow-xl hover:shadow-stone-900/5'
      }`}
    >
      {/* Product Image & Badges Container */}
      <Link
        href={`/products/${product.slug}`}
        className="block relative aspect-[4/3] w-full overflow-hidden bg-stone-100"
      >
        <img
          src={primaryImage}
          alt={productTitle}
          className={`w-full h-full object-cover object-center transition-transform duration-500 ease-out ${
            isOutOfStock ? 'grayscale-[30%]' : 'group-hover:scale-105'
          }`}
          loading="lazy"
        />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none z-10">
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full border shadow-2xs backdrop-blur-md ${storageInfo.className}`}
          >
            {storageInfo.icon}
            <span>{storageInfo.label}</span>
          </span>

          {product.isB2b ? (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white shadow-xs uppercase tracking-wider">
              {t.productCard.b2bBadge}
            </span>
          ) : null}
        </div>

        {/* Net Weight Pill */}
        <div className="absolute bottom-3 right-3 pointer-events-none z-10">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-lg bg-stone-900/80 text-white backdrop-blur-xs">
            <Scale className="w-3 h-3 text-[#F37021]" />
            {product.netWeightG}g
          </span>
        </div>
      </Link>

      {/* Product Details */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
            <span className="font-semibold text-[#D95D14] truncate text-[11px]">
              {categoryName}
            </span>
            <span className="font-mono text-[10px] text-stone-400 shrink-0">
              {product.sku}
            </span>
          </div>

          <Link href={`/products/${product.slug}`} className="block">
            <h3 className="text-sm sm:text-base font-bold text-[#231812] group-hover:text-[#F37021] transition-colors line-clamp-2 leading-snug">
              {productTitle}
            </h3>
          </Link>

          {/* Branch Stock Badge when a branch is selected */}
          {hasBranchStock && (
            <div className="pt-0.5">
              {isOutOfStock ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[11px] font-bold">
                  <Ban className="w-3 h-3 shrink-0" />
                  <span>{t.stockControl.outOfStockAtBranch}</span>
                </span>
              ) : isLowStock ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold tabular-nums">
                  <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600" />
                  <span>
                    {t.stockControl.lowStockPrefix} {availableQty}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold tabular-nums">
                  <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-600" />
                  <span>
                    {t.stockControl.availablePrefix} {availableQty}{' '}
                    {t.stockControl.availableSuffix}
                  </span>
                </span>
              )}
            </div>
          )}

          {productDesc && (
            <p className="text-xs text-stone-500 line-clamp-2 leading-relaxed">
              {productDesc}
            </p>
          )}
        </div>

        {/* Price & Add to Cart Button */}
        <div className="pt-3.5 border-t border-stone-100 flex items-center justify-between gap-3">
          <div className="min-w-0">
            {pricing.isNearExpiry ? (
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-semibold tabular-nums">
                    {locale === 'en'
                      ? `Near-expiry -${pricing.discountPercent}%`
                      : `Cận date -${pricing.discountPercent}%`}
                  </span>
                  {pricing.showRetailStrikethrough && (
                    <span className="text-[11px] font-semibold text-stone-400 line-through tabular-nums">
                      {formatCurrencyVND(pricing.originalPrice, locale)}
                    </span>
                  )}
                </div>
                <span className="block text-base sm:text-lg font-black text-[#F37021] tracking-tight tabular-nums">
                  {formatCurrencyVND(pricing.displayPrice, locale)}
                </span>
              </div>
            ) : pricing.isWholesale ? (
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                    {t.b2bRevenue.wholesaleBadge}
                  </span>
                  {pricing.showRetailStrikethrough && (
                    <span className="text-[11px] font-semibold text-stone-400 line-through tabular-nums">
                      {formatCurrencyVND(pricing.retailPrice, locale)}
                    </span>
                  )}
                </div>
                <span className="block text-base sm:text-lg font-black text-[#F37021] tracking-tight tabular-nums">
                  {formatCurrencyVND(pricing.displayPrice, locale)}
                </span>
              </div>
            ) : (
              <>
                <span className="block text-[10px] uppercase tracking-wider text-stone-500 font-semibold">
                  {t.productCard.priceLabel}
                </span>
                <span className="text-base sm:text-lg font-black text-[#F37021] tracking-tight tabular-nums">
                  {formatCurrencyVND(pricing.displayPrice, locale)}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleAdd}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 shrink-0 ${
              isOutOfStock
                ? 'bg-stone-200 text-stone-500 cursor-not-allowed shadow-none'
                : 'bg-[#231812] hover:bg-[#F37021] text-white cursor-pointer'
            }`}
          >
            {isOutOfStock ? (
              <>
                <Ban className="w-3.5 h-3.5 shrink-0" />
                <span>{t.stockControl.outOfStock}</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{t.productCard.addCart}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
