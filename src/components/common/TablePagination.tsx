'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { getPaginationRange, getPaginationTokens } from '@/utils/pagination';
import { cn } from '@/utils/cn';

export interface TablePaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  totalPagesOverride?: number;
  itemLabel?: string;
  className?: string;
}

export function TablePagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [5, 10, 20, 50],
  totalPagesOverride,
  itemLabel,
  className,
}: TablePaginationProps) {
  const { t } = useTranslation();

  if (totalItems <= 0) {
    return null;
  }

  const baseRange = getPaginationRange(totalItems, currentPage, pageSize);
  const totalPages =
    typeof totalPagesOverride === 'number' && totalPagesOverride > 0
      ? Math.max(1, Math.floor(totalPagesOverride))
      : baseRange.totalPages;
  const safePage = Math.min(Math.max(1, baseRange.safePage), totalPages);
  const start = (safePage - 1) * Math.max(1, pageSize) + 1;
  const end = Math.min(safePage * Math.max(1, pageSize), totalItems);
  const tokens = getPaginationTokens(safePage, totalPages);

  const isPrevDisabled = safePage <= 1;
  const isNextDisabled = safePage >= totalPages;

  return (
    <div
      className={cn(
        'shrink-0 px-4 sm:px-5 py-3 border-t border-stone-200/70 bg-[#F8F7F4] flex flex-wrap items-center justify-between gap-2.5 text-xs',
        className
      )}
    >
      <p className="text-stone-600 font-medium tabular-nums">
        {t.pagination.showingPrefix}{' '}
        <span className="font-bold text-[#231812]">
          {start}–{end}
        </span>{' '}
        {t.pagination.ofTotalSeparator}{' '}
        <span className="font-bold text-[#231812]">{totalItems}</span>
        {itemLabel ? ` ${itemLabel}` : ''}
      </p>

      {onPageSizeChange ? (
        <label className="flex items-center gap-2 text-stone-600 font-medium">
          <span className="hidden sm:inline">{t.pagination.perPage}</span>
          <select
            aria-label={t.pagination.perPageAriaLabel}
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-8 rounded-lg bg-white border border-stone-200 px-2 text-xs font-bold text-[#231812] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F37021]/40"
          >
            {pageSizeOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <nav
        aria-label={t.pagination.navAriaLabel}
        className="flex items-center gap-1 sm:gap-1.5 flex-wrap"
      >
        <button
          type="button"
          disabled={isPrevDisabled}
          aria-label={t.pagination.prevAriaLabel}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className="inline-flex items-center gap-1 h-8 px-2.5 sm:px-3 rounded-lg bg-white border border-stone-200 text-[#231812] font-bold transition-colors hover:border-[#F37021] hover:text-[#F37021] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F37021]/40 disabled:opacity-40 disabled:hover:border-stone-200 disabled:hover:text-[#231812] disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>{t.pagination.prev}</span>
        </button>

        <div className="flex items-center gap-1">
          {tokens.map((token, idx) =>
            token === 'ellipsis' ? (
              <span
                key={`ellipsis-${idx}`}
                aria-hidden="true"
                className="w-7 h-8 inline-flex items-center justify-center text-stone-400 font-bold select-none"
              >
                …
              </span>
            ) : (
              <button
                key={token}
                type="button"
                aria-label={`${t.pagination.pageAriaPrefix} ${token}`}
                aria-current={token === safePage ? 'page' : undefined}
                onClick={() => onPageChange(token)}
                className={cn(
                  'min-w-8 h-8 px-2 rounded-lg text-xs font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F37021]/40 cursor-pointer',
                  token === safePage
                    ? 'bg-[#231812] text-white border border-[#231812] shadow-2xs'
                    : 'bg-white text-stone-700 border border-stone-200 hover:border-[#F37021] hover:text-[#F37021]'
                )}
              >
                {token}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          disabled={isNextDisabled}
          aria-label={t.pagination.nextAriaLabel}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          className="inline-flex items-center gap-1 h-8 px-2.5 sm:px-3 rounded-lg bg-white border border-stone-200 text-[#231812] font-bold transition-colors hover:border-[#F37021] hover:text-[#F37021] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F37021]/40 disabled:opacity-40 disabled:hover:border-stone-200 disabled:hover:text-[#231812] disabled:cursor-not-allowed cursor-pointer"
        >
          <span>{t.pagination.next}</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </nav>
    </div>
  );
}
