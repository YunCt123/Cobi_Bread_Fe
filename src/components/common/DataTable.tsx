'use client';

import type { ReactNode } from 'react';
import { TableSkeleton } from './Skeletons';

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  className?: string;
  headerClassName?: string;
  render: (row: T, index: number) => ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  keyExtractor: (row: T, index: number) => string;
  isLoading?: boolean;
  loadingRows?: number;
  emptyState?: ReactNode;
  rowClassName?: (row: T, index: number) => string;
  footer?: ReactNode;
}

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  isLoading = false,
  loadingRows = 5,
  emptyState,
  rowClassName,
  footer,
}: DataTableProps<T>) {
  if (isLoading) {
    return <TableSkeleton rows={loadingRows} />;
  }

  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-black/5 bg-white shadow-2xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="border-b border-stone-200/70 bg-[#F8F7F4] text-[11px] font-bold uppercase tracking-wider text-stone-500">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3.5 ${col.headerClassName || col.className || ''}`}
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
                    : 'transition-colors hover:bg-stone-50/80'
                }
              >
                {columns.map((col) => (
                  <td key={col.key} className={`px-4 py-3.5 ${col.className || ''}`}>
                    {col.render(row, idx)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}

export const PortalDataTable = DataTable;
