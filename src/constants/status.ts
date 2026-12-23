import { OrderStatus, Role, StorageType } from '@/types';

export const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  PAID: 'bg-sky-50 text-sky-800 border-sky-200',
  CONFIRMED: 'bg-blue-50 text-blue-800 border-blue-200',
  PROCESSING: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  SHIPPING: 'bg-orange-50 text-orange-800 border-orange-200',
  DELIVERED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  CANCELLED: 'bg-red-50 text-red-700 border-red-200',
};

export const ROLE_BADGE_STYLES: Record<Role, string> = {
  ADMIN: 'bg-purple-100 text-purple-800 border-purple-200',
  BRANCH_MANAGER: 'bg-blue-100 text-blue-800 border-blue-200',
  STAFF: 'bg-teal-100 text-teal-800 border-teal-200',
  B2B: 'bg-amber-100 text-amber-800 border-amber-200',
  CUSTOMER: 'bg-stone-100 text-stone-700 border-stone-200',
};

export const STORAGE_BADGE_STYLES: Record<StorageType, string> = {
  FRESH: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  FROZEN: 'bg-cyan-50 text-cyan-800 border-cyan-200/80',
  AMBIENT: 'bg-amber-50 text-amber-900 border-amber-200/80',
};

export const ACTIVE_STATUS_STYLES = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  INACTIVE: 'bg-stone-100 text-stone-600 border-stone-200',
} as const;

export const BATCH_STATUS_STYLES = {
  IN_TRANSIT: 'bg-sky-50 text-sky-800 border-sky-200',
  AVAILABLE: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  DISPOSED: 'bg-stone-100 text-stone-600 border-stone-200',
  EXPIRED: 'bg-red-50 text-red-700 border-red-200',
} as const;

export const STOCK_REPORT_STATUS_STYLES = {
  NEW: 'bg-amber-50 text-amber-800 border-amber-200',
  READ: 'bg-emerald-50 text-emerald-700 border-emerald-200',
} as const;

export const ORDER_SOURCE_BADGE_STYLES = {
  B2B: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  POS: 'bg-teal-50 text-teal-800 border-teal-200',
  RETAIL: 'bg-orange-50 text-[#9A3412] border-orange-200',
} as const;

export const ARCHIVED_ORDER_BADGE_STYLE =
  'bg-stone-100 text-stone-600 border-stone-200' as const;

export const PAYOS_UNMATCHED_STATUS_STYLES = {
  UNMATCHED: 'bg-amber-50 text-amber-800 border-amber-200',
  ASSIGNED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  IGNORED: 'bg-stone-100 text-stone-600 border-stone-200',
} as const;

export const ORDER_STATUS_DOT_COLORS: Record<OrderStatus, string> = {
  PENDING: 'bg-amber-500',
  PAID: 'bg-sky-500',
  CONFIRMED: 'bg-blue-500',
  PROCESSING: 'bg-indigo-500',
  SHIPPING: 'bg-orange-500',
  DELIVERED: 'bg-emerald-500',
  CANCELLED: 'bg-red-500',
};

export const TIMELINE_ORDER_STEPS: OrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPING',
  'DELIVERED',
];
