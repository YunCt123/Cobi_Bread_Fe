'use client';

import {
  ACTIVE_STATUS_STYLES,
  BATCH_STATUS_STYLES,
  ORDER_SOURCE_BADGE_STYLES,
  ORDER_STATUS_STYLES,
  ROLE_BADGE_STYLES,
  STOCK_REPORT_STATUS_STYLES,
  STORAGE_BADGE_STYLES,
} from '@/constants/status';
import { B2B_RFQ_STATUS_BADGE_STYLES } from '@/constants/b2bRfq';
import type { OrderStatus } from '@/types/order';
import type { StorageType } from '@/types/product';
import type { Role } from '@/types/auth';
import type { B2bRfqStatus } from '@/types/b2b';
import { cn } from '@/utils/cn';

interface StorageBadgeLabels {
  products?: {
    badgeFresh?: string;
    badgeFreshShort?: string;
    badgeFrozen?: string;
    badgeFrozenShort?: string;
    badgeAmbient?: string;
    badgeAmbientShort?: string;
  };
}

export function getStorageBadge(storageType: StorageType | string, t?: StorageBadgeLabels) {
  switch (storageType) {
    case 'FRESH':
      return {
        label: t?.products?.badgeFresh || 'Bánh tươi trong ngày',
        shortLabel: t?.products?.badgeFreshShort || 'Bánh tươi',
        bg: 'bg-[#FFF5EA] text-[#B86B2B] border-[#F0D5B8]',
        dot: 'bg-[#C67C3B]',
      };
    case 'FROZEN':
      return {
        label: t?.products?.badgeFrozen || 'Cấp đông (-18°C)',
        shortLabel: t?.products?.badgeFrozenShort || 'Cấp đông',
        bg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        dot: 'bg-indigo-500',
      };
    default:
      return {
        label: t?.products?.badgeAmbient || 'Nhiệt độ phòng',
        shortLabel: t?.products?.badgeAmbientShort || 'Tiêu chuẩn',
        bg: 'bg-stone-100 text-stone-700 border-stone-200',
        dot: 'bg-stone-500',
      };
  }
}

interface StatusBadgeProps {
  variant?:
    | 'order'
    | 'role'
    | 'storage'
    | 'active'
    | 'batch'
    | 'stockReport'
    | 'source'
    | 'b2bRfq'
    | 'custom';
  value: string;
  label?: string;
  className?: string;
}

export function StatusBadge({ variant = 'custom', value, label, className }: StatusBadgeProps) {
  let colorClass = 'bg-stone-100 text-stone-700 border-stone-200';

  if (variant === 'order' && value in ORDER_STATUS_STYLES) {
    colorClass = ORDER_STATUS_STYLES[value as OrderStatus];
  } else if (variant === 'role' && value in ROLE_BADGE_STYLES) {
    colorClass = ROLE_BADGE_STYLES[value as Role];
  } else if (variant === 'storage' && value in STORAGE_BADGE_STYLES) {
    colorClass = STORAGE_BADGE_STYLES[value as StorageType];
  } else if (variant === 'active' && value in ACTIVE_STATUS_STYLES) {
    colorClass = ACTIVE_STATUS_STYLES[value as keyof typeof ACTIVE_STATUS_STYLES];
  } else if (variant === 'batch' && value in BATCH_STATUS_STYLES) {
    colorClass = BATCH_STATUS_STYLES[value as keyof typeof BATCH_STATUS_STYLES];
  } else if (variant === 'stockReport' && value in STOCK_REPORT_STATUS_STYLES) {
    colorClass = STOCK_REPORT_STATUS_STYLES[value as keyof typeof STOCK_REPORT_STATUS_STYLES];
  } else if (variant === 'source' && value in ORDER_SOURCE_BADGE_STYLES) {
    colorClass = ORDER_SOURCE_BADGE_STYLES[value as keyof typeof ORDER_SOURCE_BADGE_STYLES];
  } else if (variant === 'b2bRfq' && value in B2B_RFQ_STATUS_BADGE_STYLES) {
    colorClass = B2B_RFQ_STATUS_BADGE_STYLES[value as B2bRfqStatus];
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        colorClass,
        className
      )}
    >
      {label || value}
    </span>
  );
}
