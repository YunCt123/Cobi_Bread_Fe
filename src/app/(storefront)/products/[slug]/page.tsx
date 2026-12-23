'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { ProductDetailSkeleton } from '@/components/common/Skeletons';
import { EmptyState } from '@/components/common/EmptyState';
import {
  ChevronRight,
  Thermometer,
  Snowflake,
  Scale,
  Clock,
  ShoppingBag,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Minus,
  Plus,
  Loader2,
  Briefcase,
  Truck,
  ShieldCheck,
  MapPin,
  Store,
  Ban,
} from 'lucide-react';
import { branchesApi, productsApi } from '@/services';
import type { Branch, Product, ProductBranchAvailabilityItem } from '@/types';
import { useCartStore } from '@/stores/cart.store';
import { useAuthStore } from '@/stores/auth.store';
import { useBranchStore } from '@/stores/branch.store';
import { useMounted } from '@/hooks/useMounted';
import { formatVND, getStorageBadge } from '@/components/storefront/ProductCard';
import { BRAND_ASSETS } from '@/data/cobi-content';
import { clampQuantityToStock } from '@/utils/stock';
import { resolveProductPricing } from '@/utils/b2bPricing';
import { getBranchDistanceKm, getLocalizedRegionLabel } from '@/utils/location';
import {
  useTranslation,
  getLocalizedBranchName,
  getLocalizedProductName,
  getLocalizedProductDescription,
  getLocalizedProductIngredients,
  getLocalizedCategoryName,
} from '@/i18n';

export default function ProductDetailPage() {
  const params = useParams();
  const slug = params.slug as string;
  const queryClient = useQueryClient();
  const mounted = useMounted();
  const { user } = useAuthStore();
  const pricingScope = mounted && user?.role === 'B2B' ? 'B2B' : 'RETAIL';
  const { items: cartItems, addItem } = useCartStore();
  const {
    selectedBranch,
    selectedRegion,
    userLocation,
    setSelectedBranch,
    setSelectedRegion,
    openLocationModal,
  } = useBranchStore();
  const { t, locale } = useTranslation();

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [activeRegionTab, setActiveRegionTab] = useState<string | null>(null);
  const [inlineStockError, setInlineStockError] = useState<string | null>(null);

  const activeBranchIdForPricing = mounted ? selectedBranch?.id ?? null : null;

  const { data: product, isLoading, isError } = useQuery<Product>({
    queryKey: ['product', slug, locale, pricingScope, activeBranchIdForPricing],
    queryFn: () =>
      productsApi.getBySlug(slug, locale, activeBranchIdForPricing || undefined),
    enabled: Boolean(slug),
  });

  const { data: allBranches = [] } = useQuery<Branch[]>({
    queryKey: ['branches', locale],
    queryFn: () => branchesApi.getAll(locale),
    staleTime: 5 * 60 * 1000,
  });

  const {
    data: branchAvailability = [],
    isLoading: isLoadingAvailability,
  } = useQuery<ProductBranchAvailabilityItem[]>({
    queryKey: [
      'product-branch-availability',
      product?.id,
      userLocation?.lat ?? null,
      userLocation?.lng ?? null,
      locale,
    ],
    queryFn: () =>
      productsApi.getBranchAvailability(product!.id, {
        lat: userLocation?.lat,
        lng: userLocation?.lng,
        lang: locale,
      }),
    enabled: Boolean(product?.id),
    staleTime: 30 * 1000,
  });

  // Realtime sync for inventory, product details, categories, and branches
  useRealtimeEvent(
    [
      REALTIME_EVENTS.INVENTORY_UPDATED,
      REALTIME_EVENTS.PRODUCT_UPDATED,
      REALTIME_EVENTS.CATEGORY_UPDATED,
      REALTIME_EVENTS.BRANCH_UPDATED,
    ],
    (_payload, eventName) => {
      if (eventName === REALTIME_EVENTS.INVENTORY_UPDATED && product?.id) {
        queryClient.invalidateQueries({ queryKey: ['product', slug] });
        queryClient.invalidateQueries({
          queryKey: ['product-branch-availability', product.id],
        });
      } else if (eventName === REALTIME_EVENTS.PRODUCT_UPDATED) {
        queryClient.invalidateQueries({ queryKey: ['product', slug] });
        if (product?.id) {
          queryClient.invalidateQueries({
            queryKey: ['product-branch-availability', product.id],
          });
        }
      } else if (eventName === REALTIME_EVENTS.CATEGORY_UPDATED) {
        queryClient.invalidateQueries({ queryKey: ['product', slug] });
      } else if (eventName === REALTIME_EVENTS.BRANCH_UPDATED) {
        queryClient.invalidateQueries({ queryKey: ['branches'] });
        queryClient.invalidateQueries({ queryKey: ['product', slug] });
        if (product?.id) {
          queryClient.invalidateQueries({
            queryKey: ['product-branch-availability', product.id],
          });
        }
      }
    }
  );

  // Group regions present in branch availability
  const regionTabs = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const item of branchAvailability) {
      const key = (item.region || item.city || '').trim();
      if (!key) continue;
      const existing = map.get(key.toLowerCase());
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key.toLowerCase(), {
          key,
          label: getLocalizedRegionLabel(item, locale) || key,
          count: 1,
        });
      }
    }
    return Array.from(map.values());
  }, [branchAvailability, locale]);

  const effectiveRegionTab = useMemo(() => {
    if (activeRegionTab !== null) return activeRegionTab;
    if (selectedRegion) {
      const match = regionTabs.find(
        (r) => r.key.toLowerCase() === selectedRegion.toLowerCase()
      );
      if (match) return match.key;
    }
    return 'ALL';
  }, [activeRegionTab, selectedRegion, regionTabs]);

  const displayedBranchAvailability = useMemo(() => {
    const filtered =
      effectiveRegionTab === 'ALL'
        ? branchAvailability
        : branchAvailability.filter((item) => {
            const key = (item.region || item.city || '').trim().toLowerCase();
            return key === effectiveRegionTab.toLowerCase();
          });

    return [...filtered].sort((a, b) => {
      if (a.availableQty > 0 && b.availableQty === 0) return -1;
      if (a.availableQty === 0 && b.availableQty > 0) return 1;
      const distA = getBranchDistanceKm(a, userLocation);
      const distB = getBranchDistanceKm(b, userLocation);
      if (distA !== null && distB !== null) return distA - distB;
      return a.branchName.localeCompare(b.branchName);
    });
  }, [branchAvailability, effectiveRegionTab, userLocation]);

  const currentBranch = mounted ? selectedBranch : null;

  const selectedBranchAvailability = useMemo(() => {
    if (!currentBranch) return null;
    return branchAvailability.find((b) => b.branchId === currentBranch.id) || null;
  }, [branchAvailability, currentBranch]);

  const qtyAlreadyInCart = useMemo(() => {
    if (!mounted || !product) return 0;
    const found = cartItems.find((i) => i.productId === product.id);
    return found?.quantity ?? 0;
  }, [mounted, cartItems, product]);

  const availableQtyAtBranch = selectedBranchAvailability?.availableQty ?? null;
  const remainingAddable =
    availableQtyAtBranch !== null ? Math.max(0, availableQtyAtBranch - qtyAlreadyInCart) : null;

  const displayQuantity =
    remainingAddable !== null && remainingAddable > 0
      ? Math.min(quantity, remainingAddable)
      : quantity;

  if (isLoading) {
    return <ProductDetailSkeleton />;
  }

  if (isError || !product) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <EmptyState
            title={t.productDetail.notFoundTitle}
            description={t.productDetail.notFoundDesc}
            action={
              <Link
                href="/products"
                className="inline-block px-6 py-2.5 rounded-full bg-[#F37021] text-white text-xs font-bold hover:bg-[#D95D14]"
              >
                {t.productDetail.backToMenu}
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const images =
    product.images && product.images.length > 0 ? product.images : [BRAND_ASSETS.heroImage];
  const storageInfo = getStorageBadge(product.storageType, locale);
  const nutrition = product.nutritionJson;
  const productName = getLocalizedProductName(product, locale);
  const productDesc = getLocalizedProductDescription(product, locale);
  const productIngredients = getLocalizedProductIngredients(product, locale);
  const categoryName = getLocalizedCategoryName(product.category, locale);
  const pricing = resolveProductPricing(product, mounted ? user?.role : null);

  const handleSelectAvailabilityBranch = (item: ProductBranchAvailabilityItem) => {
    if (item.availableQty <= 0) return;

    const fullBranch = allBranches.find((b) => b.id === item.branchId);
    const branchObj: Branch = fullBranch ?? {
      id: item.branchId,
      name: item.branchName,
      nameEn: item.branchNameEn ?? null,
      address: item.address || '',
      addressEn: item.addressEn ?? null,
      city: item.city || item.region || '',
      cityEn: item.cityEn ?? item.regionEn ?? null,
      region: item.region ?? item.city ?? null,
      regionEn: item.regionEn ?? item.cityEn ?? null,
      latitude: item.latitude ?? null,
      longitude: item.longitude ?? null,
      distanceKm: item.distanceKm ?? null,
      openHours: item.openHours || '07:00 - 21:00',
      phone: item.phone || '0909 459 387',
      isActive: true,
    };

    setSelectedBranch(branchObj);
    if (item.region || item.city) {
      setSelectedRegion(item.region || item.city || null);
    }
    setInlineStockError(null);

    const nextRemaining = Math.max(0, item.availableQty - qtyAlreadyInCart);
    if (nextRemaining > 0 && quantity > nextRemaining) {
      setQuantity(nextRemaining);
    } else if (quantity < 1) {
      setQuantity(1);
    }

    toast.success(
      `${t.location.selectedToastPrefix} ${getLocalizedBranchName(branchObj, locale)}`
    );
  };

  const applyQuantityChange = (rawNext: number) => {
    setInlineStockError(null);

    if (availableQtyAtBranch === null) {
      setQuantity(Math.max(1, Math.floor(rawNext || 1)));
      return;
    }

    const limit = remainingAddable ?? 0;
    const clamped = clampQuantityToStock(rawNext, limit);

    if (clamped.outOfStock) {
      const msg =
        availableQtyAtBranch === 0
          ? t.stockControl.selectedBranchOutOfStock
          : t.stockControl.cartAlreadyMaxed;
      setInlineStockError(msg);
      toast.warning(msg);
      setQuantity(1);
      return;
    }

    setQuantity(clamped.quantity);
    if (clamped.clamped) {
      const msg = `${t.stockControl.maxStockWarningPrefix} ${availableQtyAtBranch} ${t.stockControl.maxStockWarningSuffix}`;
      setInlineStockError(msg);
      toast.warning(msg);
    }
  };

  const isSelectedBranchOutOfStock =
    Boolean(currentBranch) && availableQtyAtBranch !== null && availableQtyAtBranch <= 0;
  const isCartAlreadyAtMax =
    Boolean(currentBranch) &&
    availableQtyAtBranch !== null &&
    availableQtyAtBranch > 0 &&
    remainingAddable === 0;

  const handleAddToCart = () => {
    if (!currentBranch) {
      toast.info(t.stockControl.branchRequiredTitle);
      openLocationModal();
      return;
    }

    if (availableQtyAtBranch !== null) {
      if (availableQtyAtBranch <= 0) {
        setInlineStockError(t.stockControl.selectedBranchOutOfStock);
        toast.error(t.stockControl.selectedBranchOutOfStock);
        return;
      }

      const limit = remainingAddable ?? 0;
      if (limit <= 0) {
        setInlineStockError(t.stockControl.cartAlreadyMaxed);
        toast.warning(t.stockControl.cartAlreadyMaxed);
        return;
      }

      const clamped = clampQuantityToStock(displayQuantity, limit);
      if (clamped.clamped) {
        const msg = `${t.stockControl.maxStockWarningPrefix} ${availableQtyAtBranch} ${t.stockControl.maxStockWarningSuffix}`;
        setInlineStockError(msg);
        toast.warning(msg);
        setQuantity(clamped.quantity);
      }

      addItem(product, clamped.quantity);
      toast.success(
        `${t.productDetail.addedToastPrefix} ${clamped.quantity} ${t.productDetail.addedToastMid} ${productName} ${t.productDetail.addedToastSuffix}`
      );
      return;
    }

    addItem(product, displayQuantity);
    toast.success(
      `${t.productDetail.addedToastPrefix} ${displayQuantity} ${t.productDetail.addedToastMid} ${productName} ${t.productDetail.addedToastSuffix}`
    );
  };

  return (
    <div className="bg-[#FAF7F2] min-h-screen py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-stone-500 flex-wrap">
          <Link href="/" className="hover:text-[#F37021] transition-colors">
            {t.common.home}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link href="/products" className="hover:text-[#F37021] transition-colors">
            {t.common.products}
          </Link>
          {product.category && (
            <>
              <ChevronRight className="w-3.5 h-3.5" />
              <Link
                href={`/products?categorySlug=${product.category.slug}`}
                className="hover:text-[#F37021] transition-colors"
              >
                {categoryName}
              </Link>
            </>
          )}
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="font-semibold text-[#231812] min-w-0 max-w-full truncate">
            {productName}
          </span>
        </nav>

        {/* Top Grid: Product Images + Main Overview */}
        <div className="bg-white rounded-3xl border border-stone-200/80 p-4 sm:p-8 lg:p-10 shadow-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10">
            {/* LEFT: Image Gallery */}
            <div className="space-y-4">
              <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-stone-100 border border-stone-200/60 relative">
                <img
                  src={images[selectedImageIdx]}
                  alt={productName}
                  className="w-full h-full object-cover object-center"
                />

                {/* Top Storage Badge overlay */}
                <div className="absolute top-4 left-4">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border shadow-sm backdrop-blur-md ${storageInfo.className}`}
                  >
                    {storageInfo.icon}
                    <span>{storageInfo.label}</span>
                  </span>
                </div>
              </div>

              {images.length > 1 && (
                <div className="grid grid-cols-4 gap-3">
                  {images.map((imgUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedImageIdx(idx)}
                      className={`aspect-square rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                        selectedImageIdx === idx
                          ? 'border-[#F37021] shadow-md scale-[1.02]'
                          : 'border-stone-200 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={imgUrl}
                        alt={`${product.name} ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* RIGHT: Key Details, Live Branch Availability & Add to Cart */}
            <div className="flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#F37021] bg-orange-50 px-3 py-1 rounded-full border border-orange-200">
                    {categoryName}
                  </span>
                  {product.isB2b && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                      <Briefcase className="w-3 h-3" />
                      <span>{t.productCard.b2bBadge}</span>
                    </span>
                  )}
                  <span className="text-xs font-mono text-stone-400">
                    {t.productDetail.skuPrefix} {product.sku}
                  </span>
                </div>

                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#231812] leading-tight">
                  {productName}
                </h1>

                <div className="flex items-baseline gap-3 flex-wrap">
                  <span className="text-3xl font-black text-[#F37021] tabular-nums">
                    {formatVND(pricing.displayPrice, locale)}
                  </span>
                  {pricing.isNearExpiry && (
                    <>
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-xs font-semibold tabular-nums">
                        {locale === 'en'
                          ? `Near-expiry -${pricing.discountPercent}%`
                          : `Cận date -${pricing.discountPercent}%`}
                      </span>
                      {pricing.showRetailStrikethrough && (
                        <span className="text-sm font-semibold text-stone-400 line-through tabular-nums">
                          {formatVND(pricing.originalPrice, locale)}
                        </span>
                      )}
                    </>
                  )}
                  {pricing.isWholesale && (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-indigo-600 text-white text-xs font-extrabold uppercase tracking-wider shadow-xs">
                      {t.b2bRevenue.wholesaleBadge}
                    </span>
                  )}
                  {pricing.isWholesale && pricing.showRetailStrikethrough && (
                    <span className="text-sm font-semibold text-stone-400 line-through tabular-nums">
                      {t.b2bRevenue.retailStrikePrefix} {formatVND(pricing.retailPrice, locale)}
                    </span>
                  )}
                  <span className="text-xs text-stone-500 font-medium flex items-center gap-1">
                    <Scale className="w-3.5 h-3.5" />
                    {t.productDetail.netWeightLabel}{' '}
                    <strong className="text-[#231812]">{product.netWeightG}g</strong>
                  </span>
                </div>

                {productDesc && (
                  <p className="text-sm text-stone-600 leading-relaxed pt-2 border-t border-stone-100">
                    {productDesc}
                  </p>
                )}

                {/* Branch Stock Availability Panel */}
                <div className="rounded-2xl border border-[#EFE4D8] bg-[#FAF7F2] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#231812] flex items-center gap-1.5">
                        <Store className="w-4 h-4 text-[#F37021]" />
                        <span>{t.stockControl.branchAvailabilityTitle}</span>
                      </h3>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {t.stockControl.branchAvailabilitySubtitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openLocationModal}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-orange-50/80 hover:bg-orange-100 text-[11px] font-bold text-[#F37021] shrink-0 cursor-pointer transition-colors"
                    >
                      {t.location.changeBranchBtn}
                    </button>
                  </div>

                  {/* Region Filter Pills */}
                  {regionTabs.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveRegionTab('ALL')}
                        className={`min-h-[36px] px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                          effectiveRegionTab === 'ALL'
                            ? 'bg-[#231812] text-white border-[#231812]'
                            : 'bg-white text-stone-600 border-stone-200 hover:border-[#F37021]'
                        }`}
                      >
                        {t.location.allRegions}
                      </button>
                      {regionTabs.map((reg) => (
                        <button
                          key={reg.key}
                          type="button"
                          onClick={() => setActiveRegionTab(reg.key)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                            effectiveRegionTab.toLowerCase() === reg.key.toLowerCase()
                              ? 'bg-[#F37021] text-white border-[#F37021]'
                              : 'bg-white text-stone-600 border-stone-200 hover:border-[#F37021]'
                          }`}
                        >
                          {reg.label} ({reg.count})
                        </button>
                      ))}
                    </div>
                  )}

                  {isLoadingAvailability ? (
                    <div className="py-5 flex items-center justify-center gap-2 text-xs text-stone-500">
                      <Loader2 className="w-4 h-4 animate-spin text-[#F37021]" />
                      <span>{t.stockControl.loadingAvailability}</span>
                    </div>
                  ) : displayedBranchAvailability.length === 0 ? (
                    <div className="py-3 text-xs text-stone-500 text-center bg-white rounded-xl border border-stone-200">
                      {t.location.noBranchesInRegion}
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {displayedBranchAvailability.map((bItem) => {
                        const isOutOfStock = bItem.availableQty <= 0;
                        const isSelected = currentBranch?.id === bItem.branchId;
                        const distKm = getBranchDistanceKm(bItem, userLocation);
                        const branchLabel =
                          locale === 'en' && bItem.branchNameEn
                            ? bItem.branchNameEn
                            : bItem.branchName;
                        const regionLabel = getLocalizedRegionLabel(bItem, locale);

                        return (
                          <button
                            key={bItem.branchId}
                            type="button"
                            disabled={isOutOfStock}
                            onClick={() => handleSelectAvailabilityBranch(bItem)}
                            className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                              isOutOfStock
                                ? 'bg-stone-100/80 border-stone-200 opacity-70 cursor-not-allowed'
                                : isSelected
                                ? 'bg-orange-50/70 border-[#F37021] ring-1 ring-[#F37021]/30 cursor-pointer'
                                : 'bg-white border-stone-200 hover:border-[#F37021]/70 cursor-pointer'
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-[#231812] truncate">
                                  {branchLabel}
                                </span>
                                {regionLabel && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-stone-100 text-stone-600">
                                    {regionLabel}
                                  </span>
                                )}
                                {distKm !== null && (
                                  <span className="text-[10px] font-mono text-amber-800 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                                    ~{distKm} {t.location.distanceSuffix}
                                  </span>
                                )}
                              </div>
                              {bItem.address && (
                                <p className="text-[11px] text-stone-500 truncate">
                                  {locale === 'en' && bItem.addressEn
                                    ? bItem.addressEn
                                    : bItem.address}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {isOutOfStock ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 text-[11px] font-bold">
                                  <Ban className="w-3 h-3" />
                                  <span>{t.stockControl.outOfStock}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold tabular-nums">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>
                                    {t.stockControl.availablePrefix} {bItem.availableQty}{' '}
                                    {t.stockControl.availableSuffix}
                                  </span>
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Storage Guidelines Cards */}
                <div className="bg-[#FAF7F2] rounded-2xl p-4 border border-stone-200/80 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#231812] flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#F37021]" />
                    <span>{t.productDetail.storageGuideTitle}</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {product.shelfLifeChilledDays && (
                      <div className="bg-emerald-50/70 p-3 rounded-xl border border-emerald-200 flex items-start gap-2.5">
                        <Thermometer className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                        <div>
                          <span className="font-bold text-emerald-900 block">
                            {t.productDetail.chilledTitle}
                          </span>
                          <span className="text-emerald-700">
                            {t.productDetail.chilledPre}{' '}
                            <strong>
                              {product.shelfLifeChilledDays} {t.productDetail.daysUnit}
                            </strong>
                          </span>
                        </div>
                      </div>
                    )}

                    {product.shelfLifeFrozenDays && (
                      <div className="bg-cyan-50/70 p-3 rounded-xl border border-cyan-200 flex items-start gap-2.5">
                        <Snowflake className="w-4 h-4 text-cyan-700 mt-0.5 shrink-0" />
                        <div>
                          <span className="font-bold text-cyan-900 block">
                            {t.productDetail.frozenTitle}
                          </span>
                          <span className="text-cyan-700">
                            {t.productDetail.frozenPre}{' '}
                            <strong>
                              {product.shelfLifeFrozenDays} {t.productDetail.daysUnit}
                            </strong>
                          </span>
                        </div>
                      </div>
                    )}

                    {!product.shelfLifeChilledDays && !product.shelfLifeFrozenDays && (
                      <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 flex items-start gap-2.5 sm:col-span-2">
                        <Sparkles className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                        <div>
                          <span className="font-bold text-amber-900 block">
                            {t.productDetail.hotServeTitle}
                          </span>
                          <span className="text-amber-700">{t.productDetail.hotServeDesc}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Quantity & Add To Cart Action */}
              <div className="pt-4 border-t border-stone-100 space-y-3">
                {/* Active branch indicator */}
                {currentBranch ? (
                  <div className="flex items-center justify-between gap-2 text-xs bg-stone-50 border border-stone-200/80 rounded-xl px-3.5 py-2">
                    <span className="inline-flex items-center gap-1.5 text-stone-600 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-[#F37021] shrink-0" />
                      <span className="truncate">
                        {t.location.servingBranchPrefix}{' '}
                        <strong className="text-[#231812]">
                          {getLocalizedBranchName(currentBranch, locale)}
                        </strong>
                      </span>
                    </span>
                    {qtyAlreadyInCart > 0 && (
                      <span className="text-[11px] font-bold text-[#F37021] shrink-0">
                        {t.stockControl.inCartNoticePrefix} {qtyAlreadyInCart}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 text-amber-900">
                    <span className="font-semibold">{t.stockControl.selectBranchToOrder}</span>
                    <button
                      type="button"
                      onClick={openLocationModal}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-amber-200 font-bold text-[#F37021] hover:bg-orange-50 shrink-0 cursor-pointer"
                    >
                      {t.location.selectBranchBtn}
                    </button>
                  </div>
                )}

                {(inlineStockError || isSelectedBranchOutOfStock || isCartAlreadyAtMax) && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>
                      {inlineStockError ||
                        (isSelectedBranchOutOfStock
                          ? t.stockControl.selectedBranchOutOfStock
                          : t.stockControl.cartAlreadyMaxed)}
                    </span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  {/* Qty Selector with hard max = availableQty */}
                  <div className="flex items-center justify-between border border-stone-300 rounded-xl bg-white p-1 w-full sm:w-40">
                    <button
                      type="button"
                      disabled={isSelectedBranchOutOfStock || displayQuantity <= 1}
                      onClick={() => applyQuantityChange(displayQuantity - 1)}
                      aria-label="Decrease quantity"
                      className="w-10 h-10 flex items-center justify-center text-stone-600 hover:bg-stone-100 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={remainingAddable !== null ? Math.max(1, remainingAddable) : undefined}
                      disabled={isSelectedBranchOutOfStock || isCartAlreadyAtMax}
                      value={displayQuantity}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        if (!Number.isNaN(parsed)) {
                          applyQuantityChange(parsed);
                        }
                      }}
                      aria-label="Quantity"
                      className="w-14 text-center font-bold text-sm text-[#231812] bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      disabled={
                        isSelectedBranchOutOfStock ||
                        isCartAlreadyAtMax ||
                        (remainingAddable !== null && displayQuantity >= remainingAddable)
                      }
                      onClick={() => applyQuantityChange(displayQuantity + 1)}
                      aria-label="Increase quantity"
                      className="w-10 h-10 flex items-center justify-center text-stone-600 hover:bg-stone-100 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Add To Cart Button */}
                  <button
                    type="button"
                    disabled={isSelectedBranchOutOfStock || isCartAlreadyAtMax}
                    onClick={handleAddToCart}
                    className="flex-1 py-3.5 px-6 rounded-xl bg-[#F37021] hover:bg-[#D95D14] disabled:bg-stone-300 disabled:text-stone-500 text-white font-bold text-sm shadow-lg shadow-[#F37021]/25 disabled:shadow-none transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ShoppingBag className="w-5 h-5" />
                    <span>
                      {isSelectedBranchOutOfStock
                        ? t.stockControl.outOfStock
                        : !currentBranch
                        ? t.stockControl.selectBranchToOrder
                        : `${t.productDetail.addToCartBtn} • ${formatVND(
                            pricing.displayPrice * displayQuantity,
                            locale
                          )}`}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-4 text-[11px] text-stone-500">
                  <span className="flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5 text-[#F37021]" />
                    {t.productDetail.fastShipping}
                  </span>
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    {t.productDetail.freshGuarantee}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Details Grid: Ingredients & Allergens + Nutrition Facts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {/* LEFT: Ingredients & Allergen Warning */}
          <div className="bg-white rounded-3xl border border-stone-200/80 p-4 sm:p-8 shadow-xs space-y-5 min-w-0">
            <h2 className="font-display text-lg font-bold text-[#231812] flex items-center gap-2 border-b border-stone-100 pb-3">
              <Sparkles className="w-5 h-5 text-[#F37021]" />
              <span>{t.productDetail.ingredientsTitle}</span>
            </h2>

            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                {t.productDetail.ingredientsSubtitle}
              </h3>
              <p className="text-sm text-stone-700 leading-relaxed bg-[#FAF7F2] p-4 rounded-2xl border border-stone-200/50">
                {productIngredients}
              </p>
            </div>

            <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 space-y-1 leading-relaxed">
                <span className="font-bold block">{t.productDetail.allergenHeading}</span>
                <p>{t.productDetail.allergenBody}</p>
              </div>
            </div>
          </div>

          {/* RIGHT: Nutrition Facts Table */}
          <div className="bg-white rounded-3xl border border-stone-200/80 p-4 sm:p-8 shadow-xs space-y-5 min-w-0">
            <h2 className="font-display text-lg font-bold text-[#231812] border-b border-stone-100 pb-3">
              {t.productDetail.nutritionTitle}
            </h2>

            {nutrition ? (
              <div className="overflow-x-auto rounded-2xl border-2 border-[#231812]">
              <div className="min-w-[260px] text-xs">
                <div className="bg-[#231812] text-white px-4 py-2.5 flex justify-between font-bold uppercase tracking-wider">
                  <span>{t.productDetail.nutritionCol1}</span>
                  <span>
                    {t.productDetail.nutritionCol2Prefix} ({product.netWeightG}g)
                  </span>
                </div>

                <div className="divide-y divide-stone-200 bg-white">
                  <div className="px-4 py-3 flex justify-between items-center font-bold text-sm">
                    <span>{t.productDetail.calories}</span>
                    <span className="text-[#F37021] font-mono">
                      {nutrition.energyKcal ?? '-'} kcal
                    </span>
                  </div>

                  <div className="px-4 py-2.5 flex justify-between items-center text-stone-700">
                    <span>{t.productDetail.carbs}</span>
                    <span className="font-semibold font-mono">{nutrition.carbsG ?? '-'} g</span>
                  </div>

                  <div className="px-4 py-2.5 flex justify-between items-center text-stone-700">
                    <span>{t.productDetail.protein}</span>
                    <span className="font-semibold font-mono">{nutrition.proteinG ?? '-'} g</span>
                  </div>

                  <div className="px-4 py-2.5 flex justify-between items-center text-stone-700">
                    <span>{t.productDetail.fat}</span>
                    <span className="font-semibold font-mono">{nutrition.fatG ?? '-'} g</span>
                  </div>

                  <div className="px-4 py-2.5 flex justify-between items-center text-stone-700">
                    <span>{t.productDetail.sodium}</span>
                    <span className="font-semibold font-mono">{nutrition.sodiumMg ?? '-'} mg</span>
                  </div>
                </div>
              </div>
              </div>
            ) : (
              <div className="bg-stone-50 rounded-2xl p-6 text-center text-xs text-stone-500">
                {t.productDetail.nutritionPending}
              </div>
            )}

            <p className="text-[11px] text-stone-400 italic">{t.productDetail.nutritionFootnote}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
