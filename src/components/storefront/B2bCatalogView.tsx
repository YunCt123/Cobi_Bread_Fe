'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import {
  ArrowRight,
  Check,
  Clock,
  Eye,
  PackageCheck,
  Plus,
  Scale,
  Send,
  Snowflake,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { categoriesApi, productsApi } from '@/services';
import { B2bSubNav } from '@/components/storefront/B2bSubNav';
import { getStorageBadge } from '@/components/storefront/ProductCard';
import { EmptyState, ProductGridSkeleton } from '@/components/common';
import { BRAND_ASSETS } from '@/data/cobi-content';
import { useB2bQuoteStore } from '@/stores/b2bQuote.store';
import { useAuthStore } from '@/stores/auth.store';
import { useCartStore } from '@/stores/cart.store';
import { useMounted } from '@/hooks/useMounted';
import { resolveProductPricing } from '@/utils/b2bPricing';
import {
  getLocalizedCategoryName,
  getLocalizedProductName,
  useTranslation,
} from '@/i18n';
import { formatNumber, formatVND } from '@/utils/format';
import type { Category, Product } from '@/types';

function isFeaturedB2bFrozenCategory(category: Category): boolean {
  const combined = `${category.slug} ${category.name} ${category.nameEn || ''}`.toLowerCase();
  const hasB2b = combined.includes('b2b');
  const hasFrozen =
    combined.includes('đông lạnh') ||
    combined.includes('dong-lanh') ||
    combined.includes('dong lanh') ||
    combined.includes('frozen');
  return hasB2b || hasFrozen;
}

function buildQuoteHref(categoryName: string): string {
  const params = new URLSearchParams();
  if (categoryName.trim()) {
    params.set('interest', categoryName.trim());
  }
  return `/b2b?${params.toString()}#rfq-form`;
}

export function B2bCatalogView() {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const mounted = useMounted();
  const { user } = useAuthStore();
  const { addItem: addToCart } = useCartStore();
  const pricingScope = mounted && user?.role === 'B2B' ? 'B2B' : 'RETAIL';
  const { items: quoteItems, toggleItem, clearItems } = useB2bQuoteStore();
  const [manualCategoryId, setManualCategoryId] = useState<string | null>(null);

  const safeQuoteItems = useMemo(
    () => (mounted ? quoteItems : []),
    [mounted, quoteItems]
  );
  const selectedProductIds = useMemo(
    () => new Set(safeQuoteItems.map((i) => i.productId)),
    [safeQuoteItems]
  );

  const { data: categories = [], isLoading: isLoadingCategories } = useQuery<Category[]>({
    queryKey: ['b2b-catalog-categories', locale],
    queryFn: () => categoriesApi.getAll(locale),
  });

  const { data: productData, isLoading: isLoadingProducts } = useQuery({
    queryKey: ['b2b-catalog-products', locale, pricingScope],
    queryFn: () => productsApi.getAll({ limit: 100, lang: locale }),
  });

  useRealtimeEvent(
    [REALTIME_EVENTS.PRODUCT_UPDATED, REALTIME_EVENTS.CATEGORY_UPDATED],
    () => {
      queryClient.invalidateQueries({ queryKey: ['b2b-catalog-categories'] });
      queryClient.invalidateQueries({ queryKey: ['b2b-catalog-products'] });
    }
  );

  const allProducts = useMemo(() => {
    return (productData?.data || []).filter((p) => p.isActive !== false);
  }, [productData]);

  const sortedCategories = useMemo(() => {
    return [...categories].sort((a, b) => {
      const aFeatured = isFeaturedB2bFrozenCategory(a) ? 0 : 1;
      const bFeatured = isFeaturedB2bFrozenCategory(b) ? 0 : 1;
      if (aFeatured !== bFeatured) return aFeatured - bFeatured;
      return (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
    });
  }, [categories]);

  const featuredCategory = useMemo(
    () => sortedCategories.find((c) => isFeaturedB2bFrozenCategory(c)) || null,
    [sortedCategories]
  );

  const productCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of allProducts) {
      map.set(p.categoryId, (map.get(p.categoryId) || 0) + 1);
    }
    return map;
  }, [allProducts]);

  const activeCategoryId = useMemo(() => {
    if (manualCategoryId !== null) return manualCategoryId;
    if (featuredCategory && (productCountByCategory.get(featuredCategory.id) || 0) > 0) {
      return featuredCategory.id;
    }
    return 'ALL';
  }, [manualCategoryId, featuredCategory, productCountByCategory]);

  const activeCategory = useMemo(
    () => sortedCategories.find((c) => c.id === activeCategoryId) || null,
    [sortedCategories, activeCategoryId]
  );

  const filteredProducts = useMemo(() => {
    const base =
      activeCategoryId === 'ALL'
        ? allProducts
        : allProducts.filter((p) => p.categoryId === activeCategoryId);

    return [...base].sort((a, b) => {
      const aFeatured = a.isB2b || isFeaturedB2bFrozenCategory(a.category as Category) ? 0 : 1;
      const bFeatured = b.isB2b || isFeaturedB2bFrozenCategory(b.category as Category) ? 0 : 1;
      return aFeatured - bFeatured;
    });
  }, [allProducts, activeCategoryId]);

  const isLoading = isLoadingCategories || isLoadingProducts;

  return (
    <div className="bg-[#FAF7F2] min-h-screen">
      <B2bSubNav />

      {/* Dark Espresso B2B Catalog Header */}
      <section className="bg-[#231812] text-white py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-bold text-[#F37021]">
            <Snowflake className="w-3.5 h-3.5" />
            <span>{t.b2bRfq.catalogBadge}</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight">
                {t.b2bRfq.catalogTitle}
              </h1>
              <p className="text-sm sm:text-base text-stone-300 leading-relaxed">
                {t.b2bRfq.catalogSubtitle}
              </p>
            </div>

            {activeCategory ? (
              <Link
                href={buildQuoteHref(getLocalizedCategoryName(activeCategory, locale))}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 sm:px-6 py-3 rounded-full bg-[#F37021] hover:bg-[#D95D14] text-white font-bold text-xs sm:text-sm shadow-lg shadow-[#F37021]/25 transition-all shrink-0 text-center"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span className="leading-snug">
                  {t.b2bRfq.catalogSelectForQuoteBtn}:{' '}
                  {getLocalizedCategoryName(activeCategory, locale)}
                </span>
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      {/* Main Content */}
      <section className="py-10 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          {/* Category Filter + Highlight Cards */}
          <div className="bg-white rounded-3xl border border-[#EFE4D8] p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#4A3B32] flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-[#F37021]" />
                <span>{t.b2bRfq.catalogCategoryPickerTitle}</span>
              </p>
              <span className="text-xs font-bold text-[#7A6356] tabular-nums">
                {formatNumber(filteredProducts.length)} {t.b2bRfq.catalogTotalSuffix}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setManualCategoryId('ALL')}
                className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                  activeCategoryId === 'ALL'
                    ? 'bg-[#231812] text-white border-[#231812] shadow-xs'
                    : 'bg-[#FAF7F2] text-[#4A3B32] border-[#EFE4D8] hover:border-[#F37021] hover:text-[#F37021]'
                }`}
              >
                {t.b2bRfq.catalogAllCategories} ({formatNumber(allProducts.length)})
              </button>

              {sortedCategories.map((cat) => {
                const isSelected = activeCategoryId === cat.id;
                const isFlagship = isFeaturedB2bFrozenCategory(cat);
                const localizedName = getLocalizedCategoryName(cat, locale);
                const count = productCountByCategory.get(cat.id) ?? cat._count?.products ?? 0;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setManualCategoryId(cat.id)}
                    className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 sm:px-4 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer max-w-full ${
                      isSelected
                        ? 'bg-[#F37021] text-white border-[#F37021] shadow-xs'
                        : isFlagship
                        ? 'bg-orange-50 text-[#9A3412] border-orange-200 hover:border-[#F37021]'
                        : 'bg-[#FAF7F2] text-[#4A3B32] border-[#EFE4D8] hover:border-[#F37021] hover:text-[#F37021]'
                    }`}
                  >
                    {isFlagship ? <Sparkles className="w-3.5 h-3.5 shrink-0" /> : null}
                    <span className="truncate">{localizedName}</span>
                    <span className="opacity-75 tabular-nums shrink-0">({formatNumber(count)})</span>
                  </button>
                );
              })}
            </div>

            {/* Category Quick Quote Strip */}
            {sortedCategories.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-[#EFE4D8]">
                {sortedCategories.map((cat) => {
                  const localizedName = getLocalizedCategoryName(cat, locale);
                  const isFlagship = isFeaturedB2bFrozenCategory(cat);
                  const count = productCountByCategory.get(cat.id) ?? cat._count?.products ?? 0;

                  return (
                    <div
                      key={`quote-card-${cat.id}`}
                      className={`rounded-2xl p-3.5 border flex flex-wrap items-center justify-between gap-2.5 transition-colors min-w-0 ${
                        isFlagship
                          ? 'bg-gradient-to-r from-orange-50/90 to-[#FAF5EE] border-orange-200'
                          : 'bg-[#FDFBF7] border-[#EFE4D8]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-xs sm:text-sm font-bold text-[#231812] truncate">
                            {localizedName}
                          </p>
                          {isFlagship ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#F37021] text-white text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                              {t.b2bRfq.catalogFeaturedTag}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[11px] text-[#7A6356] mt-0.5 tabular-nums">
                          {formatNumber(count)} {t.b2bRfq.catalogTotalSuffix}
                        </p>
                      </div>

                      <Link
                        href={buildQuoteHref(localizedName)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-full bg-[#231812] hover:bg-[#F37021] text-white text-[11px] font-bold whitespace-nowrap transition-colors shrink-0"
                      >
                        <span>{t.b2bRfq.catalogSelectForQuoteBtn}</span>
                        <ArrowRight className="w-3 h-3 shrink-0" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Product Grid */}
          {isLoading ? (
            <ProductGridSkeleton count={8} />
          ) : filteredProducts.length === 0 ? (
            <EmptyState
              icon={<PackageCheck className="w-6 h-6" />}
              title={t.b2bRfq.catalogEmptyTitle}
              description={t.b2bRfq.catalogEmptyDesc}
              action={
                <Link
                  href="/b2b#rfq-form"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F37021] hover:bg-[#D95D14] text-white text-xs font-bold transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t.b2bRfq.heroRfqBtn}</span>
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {filteredProducts.map((product: Product) => {
                const localizedName = getLocalizedProductName(product, locale);
                const localizedCat = getLocalizedCategoryName(product.category, locale);
                const storageBadge = getStorageBadge(product.storageType, locale);
                const imageSrc =
                  product.images?.[0] || BRAND_ASSETS.heroImage;
                const isSelectedInQuote = selectedProductIds.has(product.id);
                const pricing = resolveProductPricing(
                  product,
                  mounted ? user?.role : null
                );

                return (
                  <article
                    key={product.id}
                    className={`group bg-white rounded-3xl border overflow-hidden shadow-2xs hover:shadow-lg transition-all flex flex-col ${
                      isSelectedInQuote
                        ? 'border-[#F37021] ring-2 ring-[#F37021]/20'
                        : 'border-[#EFE4D8] hover:border-orange-200'
                    }`}
                  >
                    <Link
                      href={`/products/${product.slug}`}
                      className="relative aspect-[4/3] bg-[#FAF5EE] overflow-hidden block"
                    >
                      <img
                        src={imageSrc}
                        alt={localizedName}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border backdrop-blur-xs ${storageBadge.className}`}
                        >
                          {storageBadge.icon}
                          <span>{storageBadge.shortLabel}</span>
                        </span>
                        {product.isB2b ? (
                          <span className="px-2.5 py-1 rounded-full bg-[#231812] text-white text-[10px] font-extrabold uppercase tracking-wider">
                            B2B
                          </span>
                        ) : null}
                      </div>
                    </Link>

                    <div className="p-5 flex flex-col flex-1 justify-between gap-4">
                      <div className="space-y-2">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F37021]">
                          {localizedCat}
                        </p>

                        <Link
                          href={`/products/${product.slug}`}
                          className="font-display text-base font-bold text-[#231812] hover:text-[#F37021] transition-colors line-clamp-2 block"
                        >
                          {localizedName}
                        </Link>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#7A6356] pt-1">
                          <span className="inline-flex items-center gap-1">
                            <Scale className="w-3.5 h-3.5 text-[#9C8577]" />
                            {formatNumber(product.netWeightG)}
                            {t.b2bRfq.catalogWeightUnit}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-[#9C8577]" />
                            {product.shelfLifeFrozenDays
                              ? `${t.b2bRfq.catalogFrozenShelfLifePrefix} ${formatNumber(product.shelfLifeFrozenDays)} ${t.b2bRfq.catalogDaysUnit}`
                              : `${t.b2bRfq.catalogChilledShelfLifePrefix} ${formatNumber(product.shelfLifeChilledDays)} ${t.b2bRfq.catalogDaysUnit}`}
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[#F4ECE3] space-y-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            {pricing.isWholesale && (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                                  {t.b2bRevenue.wholesaleBadge}
                                </span>
                                {pricing.showRetailStrikethrough && (
                                  <span className="text-[11px] font-semibold text-stone-400 line-through tabular-nums">
                                    {formatVND(pricing.retailPrice, locale)}
                                  </span>
                                )}
                              </div>
                            )}
                            <span className="block text-base font-black text-[#231812] tabular-nums">
                              {formatVND(pricing.displayPrice, locale)}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-stone-400 shrink-0">
                            {product.sku}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {mounted && user?.role === 'B2B' && (
                            <button
                              type="button"
                              onClick={() => addToCart(product, 1)}
                              className="inline-flex items-center justify-center gap-1 min-h-[40px] px-3 py-2 rounded-xl bg-[#231812] hover:bg-black text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.productCard.addCart}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleItem(product)}
                            aria-pressed={isSelectedInQuote}
                            className={`flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                              isSelectedInQuote
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                                : 'bg-[#F37021] hover:bg-[#D95D14] text-white'
                            }`}
                          >
                            {isSelectedInQuote ? (
                              <>
                                <Check className="w-3.5 h-3.5 shrink-0" />
                                <span>{t.b2bQuote.selectedInQuoteBtn}</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5 shrink-0" />
                                <span>{t.b2bQuote.addToQuoteBtn}</span>
                              </>
                            )}
                          </button>

                          <Link
                            href={`/products/${product.slug}`}
                            title={t.b2bRfq.catalogViewProductBtn}
                            aria-label={t.b2bRfq.catalogViewProductBtn}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#EFE4D8] text-[#4A3B32] hover:border-[#F37021] hover:text-[#F37021] transition-colors shrink-0"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* OEM Banner */}
          <div className="rounded-3xl bg-[#231812] text-white p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <h2 className="font-display text-xl sm:text-2xl font-bold">
                {t.b2bRfq.catalogCustomBannerTitle}
              </h2>
              <p className="text-sm text-stone-300 leading-relaxed">
                {t.b2bRfq.catalogCustomBannerDesc}
              </p>
            </div>
            <Link
              href="/b2b#rfq-form"
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#F37021] hover:bg-[#D95D14] text-white font-bold text-sm transition-all shrink-0"
            >
              <span>{t.b2bRfq.catalogCustomBannerBtn}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          {/* Sticky Quote Cart Summary Bar — only navigates to /b2b#rfq-form when CTA clicked */}
          {safeQuoteItems.length > 0 && (
            <div className="sticky bottom-4 z-30 pt-2">
              <div className="rounded-3xl bg-[#231812] text-white border border-orange-400/30 shadow-2xl px-4 sm:px-6 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-2xl bg-[#F37021] text-white font-black text-base flex items-center justify-center shrink-0 tabular-nums shadow-md">
                    {safeQuoteItems.length}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-extrabold text-white">
                      {t.b2bQuote.stickySummaryPrefix} {safeQuoteItems.length}{' '}
                      {t.b2bQuote.stickySummarySuffix}
                    </p>
                    <p className="text-[11px] text-stone-300 truncate">
                      {safeQuoteItems
                        .slice(0, 3)
                        .map((i) => (locale === 'en' && i.nameEn ? i.nameEn : i.name))
                        .join(' • ')}
                      {safeQuoteItems.length > 3 ? ` +${safeQuoteItems.length - 3}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={clearItems}
                    className="inline-flex items-center gap-1 min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-stone-200 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.b2bQuote.clearSelectionBtn}</span>
                  </button>

                  <Link
                    href="/b2b#rfq-form"
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 rounded-xl bg-[#F37021] hover:bg-[#D95D14] text-white text-xs sm:text-sm font-extrabold shadow-lg shadow-[#F37021]/30 transition-colors whitespace-nowrap"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>{t.b2bQuote.createRfqCta}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default B2bCatalogView;
