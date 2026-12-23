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
