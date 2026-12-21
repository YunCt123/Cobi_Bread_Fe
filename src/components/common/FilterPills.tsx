'use client';

import React from 'react';
import { formatNumber } from '@/utils/format';
import { cn } from '@/utils/cn';

export interface FilterPillItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

export interface FilterPillsProps<T extends string = string> {
  items: readonly FilterPillItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Unified filter button bar used across all 4 portal roles (Admin, Manager, Staff POS, B2B).
 * - Text + count only (zero icons, zero colored dots, zero nested inner pills).
 * - One single active/inactive visual style everywhere.
 */
export function FilterPills<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
}: FilterPillsProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 lg:pb-0',
        className
      )}
    >
      {items.map((item) => {
        const isActive = value === item.id;
        return (
          <button
            key={item.id || 'ALL'}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(item.id)}
            className={cn(
              'inline-flex h-8 sm:h-9 shrink-0 items-center justify-center rounded-full border px-3.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F37021]/35 cursor-pointer tabular-nums',
              isActive
                ? 'border-orange-200 bg-orange-50 text-[#C2410C] font-semibold'
                : 'border-stone-200/80 bg-[#F8F7F4] text-stone-600 hover:border-orange-200/70 hover:text-[#231812]'
            )}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={cn(
                  'ml-1.5 font-normal tabular-nums',
                  isActive ? 'text-[#C2410C]/75' : 'text-stone-400'
                )}
              >
                {formatNumber(item.count)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
