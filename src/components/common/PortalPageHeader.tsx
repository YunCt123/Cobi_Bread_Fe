'use client';

import React, { type ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface PortalPageHeaderProps {
  badge?: string;
  badgeExtra?: ReactNode;
  title: string;
  description?: string;
  icon?: ReactNode;
  actionLabel?: string;
  actionIcon?: ReactNode;
  onAction?: () => void;
  rightSlot?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function PortalPageHeader({
  badge,
  badgeExtra,
  title,
  description,
  icon,
  actionLabel,
  actionIcon,
  onAction,
  rightSlot,
  compact = false,
  className,
}: PortalPageHeaderProps) {
  return (
    <div
      className={cn(
        'bg-white rounded-2xl border border-black/5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4',
        compact ? 'px-4 py-3.5 sm:px-5 sm:py-4' : 'p-5 sm:p-6',
        className
      )}
    >
      <div className="space-y-1 min-w-0">
        {(badge || badgeExtra) && (
          <div className="flex items-center gap-2 flex-wrap">
            {badge && (
              <span className="px-2.5 py-0.5 rounded-md bg-orange-50 text-[#F37021] text-[11px] font-bold uppercase tracking-wider">
                {badge}
              </span>
            )}
            {badgeExtra}
          </div>
        )}
        <h1 className="text-lg sm:text-2xl font-extrabold text-[#231812] tracking-tight flex items-center gap-2">
          {icon && <span className="text-[#F37021] shrink-0">{icon}</span>}
          <span className="truncate">{title}</span>
        </h1>
        {description && (
          <p className="text-xs text-stone-500 leading-relaxed line-clamp-2 sm:line-clamp-none">
            {description}
          </p>
        )}
      </div>

      {(rightSlot || (actionLabel && onAction)) && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {rightSlot}
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="h-10 px-4 rounded-xl bg-[#F37021] hover:bg-[#D95D14] text-white text-xs font-bold shadow-md shadow-[#F37021]/20 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {actionIcon}
              <span>{actionLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
