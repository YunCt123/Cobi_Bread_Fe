'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { TableSkeleton } from './Skeletons';
import { cn } from '@/utils/cn';
import { SCROLL_LOCK_TARGET_ATTR } from '@/hooks/useLockBodyScroll';

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  className?: string;
  headerClassName?: string;
  /** Pin this column to the right edge during horizontal scrolling (e.g. row actions). */
  stickyRight?: boolean;
  render: (row: T, index: number) => ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  keyExtractor: (row: T, index: number) => string;
  isLoading?: boolean;
  loadingRows?: number;
  emptyState?: ReactNode;
  errorState?: ReactNode;
  rowClassName?: (row: T, index: number) => string;
  footer?: ReactNode;
  /** Pin table card to remaining viewport height so only the table body scrolls */
  fillHeight?: boolean;
  /** Keep thead fixed at top of scroll viewport with opaque background */
  stickyHeader?: boolean;
  className?: string;
}

function useHorizontalOverflow(depKey: number) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [hasOverflowRight, setHasOverflowRight] = useState(false);

  const measure = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setHasOverflowRight(false);
      return;
    }
    setHasOverflowRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    measure();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, depKey]);

  return { scrollRef, hasOverflowRight, onScroll: measure };
}

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  isLoading = false,
  loadingRows = 5,
  emptyState,
  errorState,
  rowClassName,
  footer,
  fillHeight = false,
  stickyHeader,
  className,
}: DataTableProps<T>) {
  const useStickyHeader = stickyHeader ?? fillHeight;
  const { scrollRef, hasOverflowRight, onScroll } = useHorizontalOverflow(
    data.length + columns.length
  );

  if (fillHeight) {
    return (
      <div
        className={cn(
          'relative flex flex-1 min-h-0 flex-col overflow-hidden rounded-2xl border border-black/5 bg-white shadow-2xs',
          className
        )}
      >
        {isLoading ? (
          <div className="flex-1 min-h-0 overflow-y-auto p-5">
            <TableSkeleton rows={loadingRows} />
          </div>
        ) : errorState ? (
          <div className="flex flex-1 min-h-0 items-center justify-center p-8">
            {errorState}
          </div>
        ) : data.length === 0 && emptyState ? (
          <div className="flex flex-1 min-h-0 items-center justify-center overflow-y-auto p-6">
            {emptyState}
          </div>
        ) : (
          <>
            <div
              ref={scrollRef}
              onScroll={onScroll}
              {...{ [SCROLL_LOCK_TARGET_ATTR]: 'portal-table' }}
              tabIndex={0}
              className="admin-table-scroll relative flex-1 min-h-0 overflow-auto overscroll-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F37021]/40"
            >
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead
                  className={cn(
                    'bg-[#F8F7F4] text-[11px] font-bold uppercase tracking-wider text-stone-500 border-b border-stone-200/80',
                    useStickyHeader &&
                      'sticky top-0 z-20 shadow-[0_1px_0_0_rgba(231,229,228,0.95)]'
                  )}
                >
                  <tr>
                    {columns.map((col) => (
                      <th
                        key={col.key}
                        className={cn(
                          'bg-[#F8F7F4] px-4 py-3.5 whitespace-nowrap',
                          col.stickyRight &&
                            'sticky right-0 z-30 border-l border-stone-200/80',
                          col.stickyRight &&
                            hasOverflowRight &&
                            'shadow-[-8px_0_12px_-8px_rgba(35,24,18,0.14)]',
                          col.headerClassName || col.className
                        )}
                      >
                        {col.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {data.map((row, idx) => (
                    <tr
                      key={keyExtractor(row, idx)}
                      className={
                        rowClassName
                          ? rowClassName(row, idx)
                          : 'group transition-colors hover:bg-stone-50/80'
                      }
                    >
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={cn(
                            'px-4 py-3.5',
                            col.stickyRight &&
                              'sticky right-0 z-10 bg-white group-hover:bg-stone-50 border-l border-stone-100',
                            col.stickyRight &&
                              hasOverflowRight &&
                              'shadow-[-8px_0_12px_-8px_rgba(35,24,18,0.12)]',
                            col.className
                          )}
                        >
                          {col.render(row, idx)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.length > 0 && footer ? (
              <div className="shrink-0">{footer}</div>
            ) : null}
          </>
        )}
      </div>
    );
  }

  if (isLoading) {
    return <TableSkeleton rows={loadingRows} />;
  }

  if (errorState) {
    return <>{errorState}</>;
  }

  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border border-black/5 bg-white shadow-2xs',
        className
      )}
    >
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="overflow-x-auto relative"
      >
        <table className="w-full text-left text-xs sm:text-sm">
          <thead
            className={cn(
              'border-b border-stone-200/70 bg-[#F8F7F4] text-[11px] font-bold uppercase tracking-wider text-stone-500',
              useStickyHeader && 'sticky top-0 z-20'
            )}
          >
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    'bg-[#F8F7F4] px-4 py-3.5 whitespace-nowrap',
                    col.stickyRight &&
                      'sticky right-0 z-30 border-l border-stone-200/80',
                    col.stickyRight &&
                      hasOverflowRight &&
                      'shadow-[-8px_0_12px_-8px_rgba(35,24,18,0.14)]',
                    col.headerClassName || col.className
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {data.map((row, idx) => (
              <tr
                key={keyExtractor(row, idx)}
                className={
                  rowClassName
                    ? rowClassName(row, idx)
                    : 'group transition-colors hover:bg-stone-50/80'
                }
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-4 py-3.5',
                      col.stickyRight &&
                        'sticky right-0 z-10 bg-white group-hover:bg-stone-50 border-l border-stone-100',
                      col.stickyRight &&
                        hasOverflowRight &&
                        'shadow-[-8px_0_12px_-8px_rgba(35,24,18,0.12)]',
                      col.className
                    )}
                  >
                    {col.render(row, idx)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.length > 0 ? footer : null}
    </div>
  );
}

export const PortalDataTable = DataTable;
