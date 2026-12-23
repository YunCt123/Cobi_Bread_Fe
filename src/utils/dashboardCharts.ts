import type { RevenueSeriesPoint } from '@/types/analytics';

/**
 * Single source of truth for revenue channel colors shared across Admin & Manager portals:
 * summary cards, chart strokes, area fills, legend dots, and active selection borders.
 */
export const REVENUE_CHANNEL_COLORS = {
  all: '#231812', // Espresso Dark — Total / All channels
  retail: '#EA580C', // Burnt Orange — Khách lẻ (Retail)
  pos: '#0F766E', // Deep Teal — Tại quầy (POS)
  b2b: '#2563EB', // Royal Blue — Sỉ B2B
} as const;

export interface NormalizedRevenuePoint extends RevenueSeriesPoint {
  revenue: number;
  retailRevenue: number;
  posRevenue: number;
  b2bRevenue: number;
}

function toFiniteNonNeg(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return n < 0 ? 0 : n;
}

/**
 * Normalizes daily revenue points without stacking/accumulating channels.
 * Guarantees e.g. { retailRevenue: 3_514_000, posRevenue: 268_000, b2bRevenue: 0 }
 * keeps b2bRevenue strictly at 0 while revenue equals the day total when present.
 */
export function normalizeRevenueChartSeries(
  points: readonly RevenueSeriesPoint[]
): NormalizedRevenuePoint[] {
  return points.map((p) => {
    const retailRevenue = toFiniteNonNeg(p.retailRevenue);
    const posRevenue = toFiniteNonNeg(p.posRevenue);
    const b2bRevenue = toFiniteNonNeg(p.b2bRevenue);
    const channelSum = retailRevenue + posRevenue + b2bRevenue;
    const rawTotal = p.revenue !== undefined && p.revenue !== null ? toFiniteNonNeg(p.revenue) : channelSum;
    const hasExplicitChannels =
      p.retailRevenue !== undefined ||
      p.posRevenue !== undefined ||
      p.b2bRevenue !== undefined;

    return {
      ...p,
      revenue: hasExplicitChannels && rawTotal === 0 && channelSum > 0 ? channelSum : rawTotal,
      retailRevenue,
      posRevenue,
      b2bRevenue,
    };
  });
}

export const STORAGE_DONUT_COLORS: Record<string, string> = {
  FRESH: '#0F766E',
  FROZEN: '#0284C7',
  AMBIENT: '#D97706',
};

const STORAGE_FALLBACK_COLOR = '#64748B';

export function getStorageDonutColor(storageType: string): string {
  return STORAGE_DONUT_COLORS[storageType] ?? STORAGE_FALLBACK_COLOR;
}

export interface StorageDonutInputItem {
  storageType: string;
  revenue: number;
  percentage?: number;
  labelVi?: string;
  labelEn?: string;
}

export type StorageDonutSlice<T extends StorageDonutInputItem> = T & {
  revenue: number;
  percentage: number;
  color: string;
};

/**
 * Prepares storage mix donut slices & legend items:
 * - Zero-revenue groups are omitted from `slices` so 0% never draws an arc or gap.
 * - Colors map strictly by `storageType` (never array index).
 * - Preserves BE percentages when provided, otherwise uses largest-remainder rounding to 100.0%.
 * - Sets `paddingAngle = 0` when only 1 non-zero slice exists so the ring renders cleanly closed.
 */
export function prepareStorageDonutSlices<T extends StorageDonutInputItem>(
  items: readonly T[]
): {
  slices: Array<StorageDonutSlice<T>>;
  legendItems: Array<StorageDonutSlice<T>>;
  totalRevenue: number;
  hasData: boolean;
  paddingAngle: number;
} {
  const normalized = items.map((item) => ({
    ...item,
    revenue: toFiniteNonNeg(item.revenue),
    rawPct: item.percentage !== undefined && Number.isFinite(Number(item.percentage))
      ? toFiniteNonNeg(item.percentage)
      : 0,
    color: getStorageDonutColor(item.storageType),
  }));

  const totalRevenue = normalized.reduce((sum, item) => sum + item.revenue, 0);
  if (totalRevenue <= 0) {
    const legendItems = normalized.map(({ rawPct, ...rest }) => {
      void rawPct;
      return { ...(rest as unknown as T), revenue: 0, percentage: 0, color: rest.color };
    });
    return {
      slices: [],
      legendItems,
      totalRevenue: 0,
      hasData: false,
      paddingAngle: 0,
    };
  }

  const hasProvidedPct = normalized.some((item) => item.revenue > 0 && item.rawPct > 0);
  let percentages: number[];
  if (hasProvidedPct) {
    percentages = normalized.map((item) => (item.revenue > 0 ? Number(item.rawPct.toFixed(1)) : 0));
  } else {
    const rawTenths = normalized.map((item) => (item.revenue / totalRevenue) * 1000);
    const floored = rawTenths.map((v) => Math.floor(v));
    let remainder = 1000 - floored.reduce((a, b) => a + b, 0);
    const order = rawTenths
      .map((v, idx) => ({ idx, frac: v - floored[idx] }))
      .sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < order.length && remainder > 0; i += 1) {
      if (normalized[order[i].idx].revenue > 0) {
        floored[order[i].idx] += 1;
        remainder -= 1;
      }
    }
    percentages = floored.map((v) => Number((v / 10).toFixed(1)));
  }

  const legendItems: Array<StorageDonutSlice<T>> = normalized.map(({ rawPct, ...rest }, idx) => {
    void rawPct;
    return {
      ...(rest as unknown as T),
      revenue: rest.revenue,
      percentage: percentages[idx] ?? 0,
      color: rest.color,
    };
  });

  const slices = legendItems.filter((item) => item.revenue > 0);
  return {
    slices,
    legendItems,
    totalRevenue,
    hasData: slices.length > 0,
    paddingAngle: slices.length > 1 ? 3 : 0,
  };
}

export function computeRevenueSeriesTotals(points: readonly RevenueSeriesPoint[]): {
  total: number;
  retail: number;
  pos: number;
  b2b: number;
} {
  const normalized = normalizeRevenueChartSeries(points);
  return normalized.reduce(
    (acc, p) => ({
      total: acc.total + p.revenue,
      retail: acc.retail + p.retailRevenue,
      pos: acc.pos + p.posRevenue,
      b2b: acc.b2b + p.b2bRevenue,
    }),
    { total: 0, retail: 0, pos: 0, b2b: 0 }
  );
}
