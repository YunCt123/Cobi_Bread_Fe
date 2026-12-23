'use client';

import React from 'react';
import { BarChart3 } from 'lucide-react';
import { formatCurrencyVND, formatNumber } from '@/utils/format';
import { REVENUE_CHANNEL_COLORS } from '@/utils/dashboardCharts';

export { REVENUE_CHANNEL_COLORS };

/**
 * High-contrast, colorblind-friendly chart palette aligned with Cobi Bread warm bakery identity
 */
export const DASHBOARD_CHART_COLORS = {
  primary: '#EA580C', // Burnt Orange (WCAG AA on white)
  primarySoft: '#FDBA74',
  espresso: '#231812', // Espresso Dark
  teal: '#0F766E', // Deep Teal (Paid / Delivered / Fresh)
  blue: '#2563EB', // Royal Blue (Frozen / Orders)
  amber: '#D97706', // Warm Amber (Ambient / Pending)
  violet: '#7C3AED', // Violet (Traffic / Visitors)
  rose: '#DC2626', // Crimson (Cancelled / Expired)
  grid: '#EFEAE2',
  axis: '#57534E',
} as const;

export const CATEGORY_DONUT_COLORS = [
  '#EA580C',
  '#0F766E',
  '#2563EB',
  '#D97706',
  '#7C3AED',
  '#231812',
] as const;

export const STORAGE_DONUT_COLORS: Record<string, string> = {
  FRESH: '#0F766E',
  FROZEN: '#0284C7',
  AMBIENT: '#D97706',
};

/**
 * Compact VND axis tick formatter — prevents duplicate "0M" ticks when revenue < 1,000,000 VND
 */
export function formatCompactVndAxis(value: number): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num === 0) return '0';
  if (Math.abs(num) >= 1_000_000_000) {
    return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  }
  if (Math.abs(num) >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (Math.abs(num) >= 1_000) {
    return `${Math.round(num / 1_000)}k`;
  }
  return String(Math.round(num));
}

interface TooltipPayloadEntry {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

interface DashboardChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  currencyKeys?: string[];
  unitSuffix?: string;
}

export function DashboardChartTooltip({
  active,
  payload,
  label,
  currencyKeys = ['revenue', 'paidRevenue'],
  unitSuffix = '',
  showTotalLabel,
}: DashboardChartTooltipProps & { showTotalLabel?: string }) {
  if (!active || !payload || payload.length === 0) return null;

  const channelKeys = new Set(['retailRevenue', 'posRevenue', 'b2bRevenue']);
  const isMultiChannel =
    payload.length > 1 && payload.some((entry) => entry.dataKey && channelKeys.has(entry.dataKey));
  const channelTotal = isMultiChannel
    ? payload.reduce((sum, entry) => {
        if (entry.dataKey && channelKeys.has(entry.dataKey)) {
          return sum + Number(entry.value ?? 0);
        }
        return sum;
      }, 0)
    : null;

  return (
    <div className="rounded-xl border border-stone-200 bg-white/98 px-3.5 py-2.5 shadow-lg backdrop-blur-sm text-xs space-y-1.5 min-w-[175px]">
      {label ? (
        <p className="font-semibold text-[#231812] border-b border-stone-100 pb-1">{label}</p>
      ) : null}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const rawVal = Number(entry.value ?? 0);
          const isCurrency =
            Boolean(entry.dataKey && currencyKeys.includes(entry.dataKey)) ||
            Boolean(
              entry.name &&
                (entry.name.toLowerCase().includes('revenue') ||
                  entry.name.toLowerCase().includes('doanh thu'))
            );
          const formatted = isCurrency
            ? formatCurrencyVND(rawVal)
            : `${formatNumber(rawVal)}${unitSuffix ? ` ${unitSuffix}` : ''}`;

          return (
            <div key={`${entry.dataKey || entry.name}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-stone-600 font-medium">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color || DASHBOARD_CHART_COLORS.primary }}
                />
                <span className="truncate max-w-[140px]">{entry.name}</span>
              </span>
              <span className="font-semibold text-[#231812] tabular-nums">{formatted}</span>
            </div>
          );
        })}
        {channelTotal !== null && (
          <div className="flex items-center justify-between gap-4 pt-1.5 mt-1 border-t border-stone-100">
            <span className="font-semibold text-[#231812]">
              {showTotalLabel || 'Tổng'}
            </span>
            <span className="font-semibold text-[#231812] tabular-nums">
              {formatCurrencyVND(channelTotal)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function ChartEmptyState({ message }: { message: string }) {
  return (
    <div className="h-full w-full rounded-xl border border-dashed border-stone-200 bg-[#FAF7F2]/60 flex flex-col items-center justify-center gap-2 text-center px-4">
      <div className="w-10 h-10 rounded-xl bg-white border border-stone-200 text-stone-400 flex items-center justify-center">
        <BarChart3 className="w-5 h-5" />
      </div>
      <p className="text-xs font-semibold text-stone-500 max-w-xs">{message}</p>
    </div>
  );
}
