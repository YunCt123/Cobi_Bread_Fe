'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Filter,
  X,
  Thermometer,
  Snowflake,
  Sun,
  Briefcase,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  MapPin,
  Store,
} from 'lucide-react';
import { categoriesApi, inventoryApi, productsApi } from '@/services';
import { Category, Product, StorageType } from '@/types';
import { useBranchStore } from '@/stores/branch.store';
import { useAuthStore } from '@/stores/auth.store';
import { useMounted } from '@/hooks/useMounted';
import { SEARCH_DEBOUNCE_MS, useDebounce } from '@/hooks/useDebounce';
import { resolveProductStockFromSnapshot } from '@/utils/stock';
import { getLocalizedRegionLabel } from '@/utils/location';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import ProductCard from '@/components/storefront/ProductCard';
import { ProductGridSkeleton } from '@/components/common/Skeletons';
import { EmptyState } from '@/components/common/EmptyState';
import {
  useTranslation,
  getLocalizedBranchName,
  getLocalizedCategoryName,
} from '@/i18n';

function ProductsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const mounted = useMounted();
  const { user } = useAuthStore();
  const pricingScope = mounted && user?.role === 'B2B' ? 'B2B' : 'RETAIL';
  const { selectedBranch, openLocationModal } = useBranchStore();
  const { t, locale } = useTranslation();

  // Sync initial filters from URL
  const categorySlugParam = searchParams.get('categorySlug') || '';
  const storageTypeParam = (searchParams.get('storageType') as StorageType) || '';
  const isB2bParam = searchParams.get('isB2b') === 'true';
  const searchParam = searchParams.get('search') || '';
  const pageParam = Number(searchParams.get('page')) || 1;

  const [searchDraft, setSearchDraft] = useState<{ base: string; value: string }>({
    base: searchParam,
    value: searchParam,
  });
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const localSearch = searchDraft.base === searchParam ? searchDraft.value : searchParam;
  const setLocalSearch = (val: string) =>
    setSearchDraft({ base: searchParam, value: val });
  const debouncedLocalSearch = useDebounce(localSearch.trim(), SEARCH_DEBOUNCE_MS);

  useEffect(() => {
    if (debouncedLocalSearch === searchParam) return;
    const params = new URLSearchParams(searchParams.toString());
    if (debouncedLocalSearch) {
      params.set('search', debouncedLocalSearch);
    } else {
      params.delete('search');
    }
    params.delete('page');
    const qs = params.toString();
    router.replace(qs ? `/products?${qs}` : '/products', { scroll: false });
  }, [debouncedLocalSearch, searchParam, searchParams, router]);

  const activeBranch = mounted ? selectedBranch : null;

  // Fetch Categories with ?lang=
  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories', locale],
    queryFn: () => categoriesApi.getAll(locale),
  });

  // Fetch Products based on query + ?lang= + ?branchId= (scoped by B2B/RETAIL pricing cache)
  const { data: productData, isLoading } = useQuery({
    queryKey: [
      'products',
      locale,
      pricingScope,
      activeBranch?.id ?? null,
      categorySlugParam,
      storageTypeParam,
      isB2bParam,
      searchParam,
      pageParam,
    ],
    queryFn: () =>
      productsApi.getAll({
        categorySlug: categorySlugParam || undefined,
        storageType: storageTypeParam || undefined,
        isB2b: isB2bParam ? true : undefined,
        search: searchParam || undefined,
        page: pageParam,
        limit: 12,
        lang: locale,
        branchId: activeBranch?.id || undefined,
      }),
  });

  // Single-request availabilityMap fetch for all products at selectedBranch
  const { data: branchAvailabilitySnapshot } = useQuery({
    queryKey: ['branch-availability-snapshot', activeBranch?.id, locale],
    queryFn: () => inventoryApi.getBranchAvailabilitySnapshot(activeBranch!.id, locale),
    enabled: Boolean(activeBranch?.id),
    staleTime: 20 * 1000,
  });

  // Realtime sync for inventory, products, categories, and branches
  useRealtimeEvent(
    [
      REALTIME_EVENTS.INVENTORY_UPDATED,
      REALTIME_EVENTS.PRODUCT_UPDATED,
      REALTIME_EVENTS.CATEGORY_UPDATED,
      REALTIME_EVENTS.BRANCH_UPDATED,
    ],
    (_payload, eventName) => {
      if (eventName === REALTIME_EVENTS.INVENTORY_UPDATED) {
        queryClient.invalidateQueries({ queryKey: ['products'] });
        if (activeBranch?.id) {
          queryClient.invalidateQueries({
            queryKey: ['branch-availability-snapshot', activeBranch.id],
          });
        }
      } else if (eventName === REALTIME_EVENTS.PRODUCT_UPDATED) {
        queryClient.invalidateQueries({ queryKey: ['products'] });
        if (activeBranch?.id) {
          queryClient.invalidateQueries({
            queryKey: ['branch-availability-snapshot', activeBranch.id],
          });
        }
      } else if (eventName === REALTIME_EVENTS.CATEGORY_UPDATED) {
        queryClient.invalidateQueries({ queryKey: ['categories'] });
      } else if (eventName === REALTIME_EVENTS.BRANCH_UPDATED) {
        queryClient.invalidateQueries({ queryKey: ['branches'] });
        queryClient.invalidateQueries({ queryKey: ['branches-geo'] });
        queryClient.invalidateQueries({ queryKey: ['products'] });
      }
    }
  );

  const products: Product[] = productData?.data || [];
  const meta = productData?.meta;

  const updateFilters = (updates: Record<string, string | null | undefined>) => {
    const params = new URLSearchParams(searchParams.toString());

    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === undefined || value === '' || value === 'false') {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    });

    if (!('page' in updates)) {
      params.delete('page');
    }

    router.push(`/products?${params.toString()}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateFilters({ search: localSearch.trim() || null });
  };

  const clearAllFilters = () => {
    setLocalSearch('');
    router.push('/products');
  };

  const activeCategoryObj = categories.find((c) => c.slug === categorySlugParam);
  const activeCategoryDisplay = activeCategoryObj
    ? getLocalizedCategoryName(activeCategoryObj, locale)
    : categorySlugParam;

  const hasAnyFilter = Boolean(categorySlugParam || storageTypeParam || isB2bParam || searchParam);

  const storageFilterOptions: {
    value: StorageType | '';
    label: string;
    icon: React.ReactNode;
  }[] = [
    { value: '', label: t.productsPage.allTemperatures, icon: null },
    {
      value: 'FRESH',
      label: t.storage.freshFull,
      icon: <Thermometer className="w-3.5 h-3.5 text-emerald-600" />,
    },
    {
      value: 'FROZEN',
      label: t.storage.frozenFull,
      icon: <Snowflake className="w-3.5 h-3.5 text-cyan-600" />,
    },
    {
      value: 'AMBIENT',
      label: t.storage.ambientFull,
      icon: <Sun className="w-3.5 h-3.5 text-amber-600" />,
    },
  ];

  const getStorageChipLabel = (st: StorageType) => {
    if (st === 'FRESH') return t.storage.freshFull;
    if (st === 'FROZEN') return t.storage.frozenFull;
    return t.storage.ambientFull;
  };

  return (
    <div className="bg-[#FAF7F2] min-h-screen py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-stone-500">
          <Link href="/" className="hover:text-[#F37021] transition-colors">
            {t.common.home}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="font-semibold text-[#231812]">{t.productsPage.breadcrumb}</span>
        </nav>

        {/* Title Header */}
        <div className="bg-white rounded-3xl border border-stone-200/80 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#231812] tracking-tight">
              {t.productsPage.title}
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 mt-1">
              {t.productsPage.subtitle}
            </p>
          </div>
          {meta && (
            <div className="text-xs font-semibold text-stone-600 bg-orange-50/70 px-4 py-2 rounded-full border border-orange-200/60 self-start md:self-center">
              {t.productsPage.foundPrefix}{' '}
              <span className="text-[#F37021] font-bold">{meta.total}</span>{' '}
              {t.productsPage.foundSuffix}
            </div>
          )}
        </div>

        {/* Compact Branch Stock Strip */}
        <div className="bg-white rounded-2xl border border-[#EFE4D8] px-4 sm:px-5 py-3 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-orange-50 text-[#F37021] flex items-center justify-center shrink-0">
              {activeBranch ? <Store className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
            </span>
            {activeBranch ? (
              <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-stone-500 font-medium">
                  {t.stockControl.viewingBranchStockPrefix}
                </span>
                <strong className="text-[#231812] font-bold truncate">
                  {getLocalizedBranchName(activeBranch, locale)}
                </strong>
                {getLocalizedRegionLabel(activeBranch, locale) && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                    {getLocalizedRegionLabel(activeBranch, locale)}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-stone-600 font-medium">
                {t.stockControl.noBranchSelectedBanner}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={openLocationModal}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#231812] hover:bg-[#F37021] text-white text-xs font-bold transition-colors shrink-0 self-start sm:self-center cursor-pointer"
          >
            {activeBranch ? t.location.changeBranchBtn : t.location.selectBranchBtn}
          </button>
        </div>

        {/* Main Grid: Filters Sidebar + Catalog */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 lg:gap-8">
          {/* LEFT SIDEBAR: Filters (Collapsible on mobile so products stay visible) */}
          <aside className="lg:col-span-1 space-y-4 min-w-0">
            <div className="bg-white rounded-3xl border border-stone-200/80 p-4 sm:p-5 shadow-xs space-y-5 lg:sticky lg:top-24">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsMobileFiltersOpen((prev) => !prev)}
                  aria-expanded={isMobileFiltersOpen}
                  className="lg:pointer-events-none flex items-center justify-between flex-1 min-h-[36px] text-sm font-bold text-[#231812] cursor-pointer lg:cursor-default"
                >
                  <span className="flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-[#F37021]" />
                    <span>{t.productsPage.filterTitle}</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-stone-400 transition-transform lg:hidden ${
                      isMobileFiltersOpen ? 'rotate-180 text-[#F37021]' : ''
                    }`}
                  />
                </button>
                {hasAnyFilter && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="min-h-[36px] px-2 text-[11px] font-bold text-red-600 hover:underline cursor-pointer shrink-0"
                  >
                    {t.productsPage.clearAll}
                  </button>
                )}
              </div>

              {/* Search by Name / SKU (always accessible) */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  {t.productsPage.searchLabel}
                </label>
                <form onSubmit={handleSearchSubmit} className="relative">
                  <input
                    type="text"
                    value={localSearch}
                    onChange={(e) => setLocalSearch(e.target.value)}
                    placeholder={t.productsPage.searchInputPlaceholder}
                    className="w-full min-h-[42px] pl-3.5 pr-11 py-2 rounded-xl border border-stone-200 bg-[#FAF7F2] text-sm sm:text-xs focus:outline-none focus:border-[#F37021]"
                  />
                  <button
                    type="submit"
                    aria-label={t.common.searchBtn}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-stone-500 hover:text-[#F37021] cursor-pointer"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                </form>
              </div>

              {/* Collapsible Filter Groups on Mobile, Always Open on Desktop */}
              <div className={`${isMobileFiltersOpen ? 'block' : 'hidden'} lg:block space-y-6`}>
                {/* Category Filter */}
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-stone-500 block">
                    {t.productsPage.categoryLabel}
                  </label>
                  <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
                    <button
                      type="button"
                      onClick={() => {
                        updateFilters({ categorySlug: null });
                        setIsMobileFiltersOpen(false);
                      }}
                      className={`w-full min-h-[40px] text-left px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                        !categorySlugParam
                          ? 'bg-[#231812] text-white font-bold'
                          : 'text-stone-700 hover:bg-orange-50'
                      }`}
                    >
                      {t.common.allCategories}
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          updateFilters({ categorySlug: cat.slug });
                          setIsMobileFiltersOpen(false);
                        }}
                        className={`w-full min-h-[40px] text-left px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer flex items-center justify-between ${
                          categorySlugParam === cat.slug
                            ? 'bg-[#F37021] text-white font-bold shadow-xs'
                            : 'text-stone-700 hover:bg-orange-50'
                        }`}
                      >
                        <span className="truncate">
                          {getLocalizedCategoryName(cat, locale)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Storage Condition Filter */}
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-stone-500 block">
                    {t.productsPage.storageLabel}
                  </label>
                  <div className="space-y-1.5">
                    {storageFilterOptions.map((item) => (
                      <button
                        key={item.value || 'ALL'}
                        type="button"
                        onClick={() => {
                          updateFilters({ storageType: item.value || null });
                          setIsMobileFiltersOpen(false);
                        }}
                        className={`w-full min-h-[40px] flex items-center gap-2 px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                          storageTypeParam === item.value
                            ? 'bg-[#231812] text-white font-bold'
                            : 'bg-[#FAF7F2] text-stone-700 hover:bg-stone-200/60'
                        }`}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* B2B Filter */}
                <div className="pt-2 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => {
                      updateFilters({ isB2b: isB2bParam ? null : 'true' });
                      setIsMobileFiltersOpen(false);
                    }}
                    className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      isB2bParam
                        ? 'bg-blue-50 border-blue-300 text-blue-900 shadow-xs'
                        : 'bg-white border-stone-200 text-stone-700 hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Briefcase
                        className={`w-4 h-4 shrink-0 ${isB2bParam ? 'text-blue-700' : 'text-stone-400'}`}
                      />
                      <div className="text-left">
                        <span className="block">{t.productsPage.b2bLabel}</span>
                        <span className="text-[10px] font-normal text-stone-500">
                          {t.productsPage.b2bSub}
                        </span>
                      </div>
                    </div>
                    <div
                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        isB2bParam ? 'border-blue-700 bg-blue-700' : 'border-stone-300'
                      }`}
                    >
                      {isB2bParam && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </aside>

          {/* RIGHT CATALOG GRID */}
          <div className="lg:col-span-3 space-y-6 min-w-0">
            {/* Active Filters Chips */}
            {hasAnyFilter && (
              <div className="flex flex-wrap items-center gap-2 bg-white p-3 rounded-2xl border border-stone-200/80 text-xs">
                <span className="text-stone-500 font-medium mr-1">
                  {t.productsPage.filteringBy}
                </span>
                {categorySlugParam && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-orange-50 text-[#F37021] font-semibold border border-orange-200">
                    <span>{activeCategoryDisplay}</span>
                    <button
                      type="button"
                      onClick={() => updateFilters({ categorySlug: null })}
                      aria-label={t.common.close}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {storageTypeParam && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-cyan-50 text-cyan-800 font-semibold border border-cyan-200">
                    <span>{getStorageChipLabel(storageTypeParam)}</span>
                    <button
                      type="button"
                      onClick={() => updateFilters({ storageType: null })}
                      aria-label={t.common.close}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {isB2bParam && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-blue-50 text-blue-800 font-semibold border border-blue-200">
                    <span>{t.common.b2b}</span>
                    <button
                      type="button"
                      onClick={() => updateFilters({ isB2b: null })}
                      aria-label={t.common.close}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {searchParam && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-stone-100 text-stone-800 font-semibold">
                    <span>
                      {t.productsPage.keywordPrefix} &quot;{searchParam}&quot;
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setLocalSearch('');
                        updateFilters({ search: null });
                      }}
                      aria-label={t.common.close}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>
            )}

            {/* Loading State */}
            {isLoading ? (
              <ProductGridSkeleton count={6} />
            ) : products.length === 0 ? (
              /* Empty State */
              <EmptyState
                icon={<Filter className="w-6 h-6" />}
                title={t.productsPage.emptyTitle}
                description={t.productsPage.emptyDesc}
                action={
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="px-6 py-2.5 rounded-full bg-[#F37021] text-white text-xs font-bold hover:bg-[#D95D14] cursor-pointer"
                  >
                    {t.productsPage.resetFilters}
                  </button>
                }
              />
            ) : (
              /* Products Grid */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {products.map((product) => {
                  const hasSnapshot = Boolean(activeBranch && branchAvailabilitySnapshot);
                  const stockQty = hasSnapshot
                    ? resolveProductStockFromSnapshot(branchAvailabilitySnapshot, product.id)
                        .availableQty
                    : undefined;
                  const activeBranchName = activeBranch
                    ? getLocalizedBranchName(activeBranch, locale)
                    : null;

                  return (
                    <ProductCard
                      key={product.id}
                      product={product}
                      availableQty={stockQty}
                      branchName={activeBranchName}
                    />
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {meta && meta.totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-4">
                <button
                  type="button"
                  disabled={meta.page <= 1}
                  onClick={() => updateFilters({ page: String(meta.page - 1) })}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700 disabled:opacity-40 cursor-pointer hover:bg-orange-50"
                >
                  {t.common.previousPage}
                </button>
                <span className="text-xs font-bold text-stone-600 px-3">
                  {t.common.pagePrefix} {meta.page} / {meta.totalPages}
                </span>
                <button
                  type="button"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => updateFilters({ page: String(meta.page + 1) })}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700 disabled:opacity-40 cursor-pointer hover:bg-orange-50"
                >
                  {t.common.nextPage}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ProductsSuspenseFallback() {
  return (
    <div className="min-h-screen bg-[#FAF7F2] py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <ProductGridSkeleton count={6} />
      </div>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<ProductsSuspenseFallback />}>
      <ProductsContent />
    </Suspense>
  );
}
