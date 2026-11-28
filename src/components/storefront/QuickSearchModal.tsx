'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRight, Loader2, Plus, Search, Sparkles, X } from 'lucide-react';
import { useDebounce } from '@/hooks/useDebounce';
import { useTranslation } from '@/hooks/useTranslation';
import { productsApi } from '@/services/productService';
import { useCartStore } from '@/stores/cart.store';
import { BRAND_ASSETS } from '@/data/cobi-content';
import { formatCurrencyVND } from '@/utils/format';
import { getLocalizedCategoryName, getLocalizedProductName } from '@/utils/localize';
import { getStorageBadge } from './ProductCard';
import type { Product } from '@/types/product';

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
}

const POPULAR_KEYWORDS = ['Shokupan', 'Croissant', 'Pocket Toast', 'Brioche', 'Sourdough'];

export function QuickSearchModal({ open, onClose }: QuickSearchModalProps) {
  const router = useRouter();
  const { t, locale } = useTranslation();
  const { addItem } = useCartStore();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query.trim(), 300);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const { data: productData, isFetching } = useQuery({
    queryKey: ['quick-search-products', debouncedQuery, locale],
    queryFn: () =>
      productsApi.getAll({
        search: debouncedQuery || undefined,
        limit: 6,
        lang: locale,
      }),
    enabled: open,
    staleTime: 30 * 1000,
  });

  if (!open) return null;

  const suggestions: Product[] = productData?.data ?? [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed) {
      router.push(`/products?search=${encodeURIComponent(trimmed)}`);
      onClose();
    } else {
      router.push('/products');
      onClose();
    }
  };

  const handleQuickAdd = (e: React.MouseEvent, product: Product) => {
    e.preventDefault();
    e.stopPropagation();
    if (product.isActive === false) return;
    addItem(product, 1);
    const title = getLocalizedProductName(product, locale);
    toast.success(
      `${t.productDetail.addedToastPrefix} 1 ${t.productDetail.addedToastMid} ${title} ${t.productDetail.addedToastSuffix}`
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/60 p-4 pt-16 sm:pt-24 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-3xl border border-[#E8DFD1] bg-white shadow-2xl">
        {/* Search Header Form */}
        <form onSubmit={handleSubmit} className="border-b border-stone-100 bg-[#FAF7F2] p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F37021]">
              <Sparkles className="w-3.5 h-3.5" />
              {t.quickSearch.modalTitle}
            </span>
            <span className="text-[11px] text-stone-400 hidden sm:inline">
              {t.quickSearch.escToClose}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8A7560] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.quickSearch.placeholder}
                autoFocus
                className="w-full rounded-2xl border border-stone-200 bg-white pl-10 pr-9 py-2.5 text-sm text-[#231812] outline-none transition focus:border-[#F37021]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="submit"
              className="rounded-2xl bg-[#F37021] hover:bg-[#D95D14] px-4 py-2.5 text-xs font-bold text-white transition cursor-pointer shrink-0"
            >
              {t.common.searchBtn}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.close}
              className="rounded-xl p-2 text-stone-400 hover:bg-stone-200/60 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Popular keywords pills */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-stone-500 mr-1">
              {t.quickSearch.popularKeywords}
            </span>
            {POPULAR_KEYWORDS.map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() => setQuery(kw)}
                className="rounded-full border border-stone-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-stone-700 hover:border-[#F37021] hover:text-[#F37021] transition cursor-pointer"
              >
                {kw}
              </button>
            ))}
          </div>
        </form>

        {/* Suggestions Body */}
        <div className="max-h-[60vh] overflow-y-auto p-4 sm:p-5">
          {isFetching ? (
            <div className="space-y-3 py-4">
              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-stone-500 mb-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#F37021]" />
                <span>{t.quickSearch.searching}</span>
              </div>
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="flex items-center gap-3.5 rounded-2xl border border-stone-100 p-3 animate-pulse"
                >
                  <div className="h-14 w-14 rounded-xl bg-stone-200 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-40 rounded bg-stone-200" />
                    <div className="h-3 w-24 rounded bg-stone-100" />
                  </div>
                  <div className="h-6 w-20 rounded bg-stone-200" />
                </div>
              ))}
            </div>
          ) : suggestions.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="font-display text-base font-bold text-[#231812]">
                {t.quickSearch.noResultsTitle}
              </p>
              <p className="text-xs text-stone-500 max-w-sm mx-auto">
                {t.quickSearch.noResultsDesc}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {suggestions.map((product) => {
                const title = getLocalizedProductName(product, locale);
                const categoryName = getLocalizedCategoryName(product.category, locale);
                const storageInfo = getStorageBadge(product.storageType, locale);
                const img = product.images?.[0] || BRAND_ASSETS.heroImage;

                return (
                  <div
                    key={product.id}
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-stone-200/70 bg-white p-2.5 hover:border-[#F37021]/60 hover:bg-[#FAF7F2]/60 transition"
                  >
                    <Link
                      href={`/products/${product.slug}`}
                      onClick={onClose}
                      className="flex flex-1 items-center gap-3.5 min-w-0"
                    >
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-100 aspect-square">
                        <img
                          src={img}
                          alt={title}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-semibold text-[#D95D14] truncate">
                            {categoryName}
                          </span>
                          <span className="text-[10px] font-mono text-stone-400">
                            {product.sku}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${storageInfo.className}`}
                          >
                            {storageInfo.icon}
                            <span>{storageInfo.shortLabel}</span>
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-sm font-bold text-[#231812] group-hover:text-[#F37021] transition-colors">
                          {title}
                        </p>
                      </div>
                    </Link>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-black text-[#F37021] tabular-nums">
                        {formatCurrencyVND(product.price, locale)}
                      </span>
                      <button
                        type="button"
                        disabled={product.isActive === false}
                        onClick={(e) => handleQuickAdd(e, product)}
                        title={t.productCard.addCart}
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#231812] text-white hover:bg-[#F37021] disabled:bg-stone-200 disabled:text-stone-400 transition cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer link to all products */}
        <div className="border-t border-stone-100 bg-[#FAF7F2] px-5 py-3 flex items-center justify-between">
          <Link
            href={query.trim() ? `/products?search=${encodeURIComponent(query.trim())}` : '/products'}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F37021] hover:underline"
          >
            <span>{t.quickSearch.viewAllResults}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default QuickSearchModal;
