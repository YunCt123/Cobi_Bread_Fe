import type { B2bRfqStatus } from '@/types/b2b';

export const B2B_RFQ_STATUSES: B2bRfqStatus[] = [
  'NEW',
  'CONTACTED',
  'QUOTED',
  'WON',
  'COMPLETED',
  'LOST',
  'CANCELLED',
];

/**
 * Distinct high-contrast status badge tokens (WCAG AA >= 4.5:1):
 * - WON: emerald (deal signed / account provisioned)
 * - COMPLETED: indigo (fulfillment / onboarding fully completed — distinct hue from WON)
 */
export const B2B_RFQ_STATUS_BADGE_STYLES: Record<B2bRfqStatus, string> = {
  NEW: 'bg-sky-50 text-sky-700 border-sky-200',
  CONTACTED: 'bg-amber-50 text-amber-800 border-amber-200',
  QUOTED: 'bg-purple-50 text-purple-700 border-purple-200',
  WON: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-indigo-50 text-indigo-800 border-indigo-300',
  LOST: 'bg-rose-50 text-rose-700 border-rose-200',
  CANCELLED: 'bg-stone-100 text-stone-600 border-stone-200',
};

export const B2B_RFQ_STATUS_DOT_COLORS: Record<B2bRfqStatus, string> = {
  NEW: 'bg-sky-500',
  CONTACTED: 'bg-amber-500',
  QUOTED: 'bg-purple-500',
  WON: 'bg-emerald-500',
  COMPLETED: 'bg-indigo-600',
  LOST: 'bg-rose-500',
  CANCELLED: 'bg-stone-400',
};
