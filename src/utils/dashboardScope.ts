import type { AnalyticsRevenueSource } from '@/types/analytics';

export interface DashboardScope {
  branchId: string; // 'all' | branch uuid
  source: AnalyticsRevenueSource;
  days: 7 | 30 | 90;
}

const VALID_SOURCES: AnalyticsRevenueSource[] = ['all', 'retail', 'pos', 'b2b'];
const VALID_DAYS = [7, 30, 90] as const;

export const DEFAULT_DASHBOARD_SCOPE: DashboardScope = {
  branchId: 'all',
  source: 'all',
  days: 30,
};

function normalizeSource(val: unknown): AnalyticsRevenueSource {
  const s = String(val ?? '').trim().toLowerCase();
  return (VALID_SOURCES as string[]).includes(s) ? (s as AnalyticsRevenueSource) : 'all';
}

function normalizeDays(val: unknown): DashboardScope['days'] | null {
  const n = Number(String(val ?? '').replace(/d$/i, ''));
  return (VALID_DAYS as readonly number[]).includes(n) ? (n as DashboardScope['days']) : null;
}

/**
 * URL query wins; otherwise fall back to the stored (session) scope; otherwise defaults.
 */
export function parseDashboardScope(
  params: URLSearchParams,
  fallback?: Partial<DashboardScope> | null
): DashboardScope {
  const hasUrlScope =
    params.has('branchId') || params.has('source') || params.has('range') || params.has('days');
  const base = { ...DEFAULT_DASHBOARD_SCOPE, ...(hasUrlScope ? {} : fallback ?? {}) };

  const branchRaw = params.get('branchId');
  const branchId = hasUrlScope
    ? (branchRaw || 'all').trim() || 'all'
    : base.branchId || 'all';

  const source = hasUrlScope
    ? normalizeSource(params.get('source'))
    : normalizeSource(base.source);

  const days = hasUrlScope
    ? normalizeDays(params.get('range') ?? params.get('days')) ?? DEFAULT_DASHBOARD_SCOPE.days
    : normalizeDays(base.days) ?? DEFAULT_DASHBOARD_SCOPE.days;

  return { branchId, source, days };
}

export function buildDashboardScopeQuery(scope: DashboardScope): string {
  return `branchId=${scope.branchId || 'all'}&source=${scope.source}&range=${scope.days}d`;
}

export function formatDashboardScopeLabel(opts: {
  branchId: string;
  branchName?: string | null;
  source: AnalyticsRevenueSource;
  allBranchesLabel: string;
  sourceLabels: Record<AnalyticsRevenueSource, string>;
}): string {
  const branchPart =
    opts.branchId && opts.branchId !== 'all'
      ? opts.branchName || opts.allBranchesLabel
      : opts.allBranchesLabel;
  return opts.source === 'all'
    ? branchPart
    : `${branchPart} · ${opts.sourceLabels[opts.source]}`;
}
