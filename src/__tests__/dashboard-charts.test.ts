import assert from 'node:assert/strict';
import {
  REVENUE_CHANNEL_COLORS,
  STORAGE_DONUT_COLORS,
  computeRevenueSeriesTotals,
  normalizeRevenueChartSeries,
  prepareStorageDonutSlices,
} from '@/utils/dashboardCharts';

// Test 1: sample data from bug report (retail 3,514,000, pos 268,000, b2b 0)
{
  const series = normalizeRevenueChartSeries([
    {
      date: '2026-12-20',
      label: '20/12',
      revenue: 0,
      orders: 0,
      retailRevenue: 0,
      posRevenue: 0,
      b2bRevenue: 0,
    },
    {
      date: '2026-12-21',
      label: '21/12',
      revenue: 3_782_000,
      orders: 12,
      retailRevenue: 3_514_000,
      posRevenue: 268_000,
      b2bRevenue: 0,
    },
    {
      date: '2026-12-22',
      label: '22/12',
      revenue: 0,
      orders: 0,
      retailRevenue: 0,
      posRevenue: 0,
      b2bRevenue: 0,
    },
  ]);

  assert.equal(series[1].retailRevenue, 3_514_000, 'retail must peak at 3,514,000 on exact day');
  assert.equal(series[1].posRevenue, 268_000, 'pos must equal 268,000 on exact day');
  assert.equal(series[1].b2bRevenue, 0, 'b2b must stay flat at 0 (never stacked on retail+pos)');
  assert.equal(series[1].revenue, 3_782_000, 'day total equals retail + pos + b2b');

  const totals = computeRevenueSeriesTotals(series);
  assert.deepEqual(totals, {
    total: 3_782_000,
    retail: 3_514_000,
    pos: 268_000,
    b2b: 0,
  });
}

// Test 2: distinct fixed colors for all 4 channels
{
  const uniqueColors = new Set(Object.values(REVENUE_CHANNEL_COLORS));
  assert.equal(uniqueColors.size, 4, 'all/retail/pos/b2b must have 4 distinct fixed colors');
}

// Test 3: missing/undefined/negative channel values clamp safely to 0
{
  const series = normalizeRevenueChartSeries([
    {
      date: '2026-12-23',
      label: '23/12',
      revenue: 0,
      orders: 1,
      retailRevenue: 150_000,
      posRevenue: undefined,
      b2bRevenue: -100,
    },
  ]);
  assert.equal(series[0].retailRevenue, 150_000);
  assert.equal(series[0].posRevenue, 0);
  assert.equal(series[0].b2bRevenue, 0);
  assert.equal(series[0].revenue, 150_000);
}

// Test 4: Storage donut with 0 / 83.9 / 16.1 — FRESH=0% omitted from slices, legend colors match storageType
{
  const result = prepareStorageDonutSlices([
    { storageType: 'FRESH', revenue: 0, percentage: 0, labelVi: 'Bánh tươi' },
    { storageType: 'FROZEN', revenue: 839_000, percentage: 83.9, labelVi: 'Đông lạnh' },
    { storageType: 'AMBIENT', revenue: 161_000, percentage: 16.1, labelVi: 'Nhiệt độ phòng' },
  ]);

  assert.equal(result.hasData, true);
  assert.equal(result.slices.length, 2, '0% FRESH must NOT produce a donut slice');
  assert.deepEqual(
    result.slices.map((s) => s.storageType),
    ['FROZEN', 'AMBIENT']
  );
  assert.equal(result.paddingAngle, 3);
  const sumPct = result.slices.reduce((sum, s) => sum + s.percentage, 0);
  assert.equal(Number(sumPct.toFixed(1)), 100.0);
  for (const slice of result.slices) {
    const legendMatch = result.legendItems.find((l) => l.storageType === slice.storageType);
    assert.ok(legendMatch);
    assert.equal(slice.color, STORAGE_DONUT_COLORS[slice.storageType]);
    assert.equal(legendMatch.color, slice.color);
  }
  const freshLegend = result.legendItems.find((l) => l.storageType === 'FRESH');
  assert.equal(freshLegend?.percentage, 0);
  assert.equal(freshLegend?.color, STORAGE_DONUT_COLORS.FRESH);
}

// Test 5: Single non-zero slice has paddingAngle=0 (full closed ring)
{
  const result = prepareStorageDonutSlices([
    { storageType: 'FRESH', revenue: 0, percentage: 0 },
    { storageType: 'FROZEN', revenue: 500_000, percentage: 100 },
    { storageType: 'AMBIENT', revenue: 0, percentage: 0 },
  ]);
  assert.equal(result.hasData, true);
  assert.equal(result.slices.length, 1);
  assert.equal(result.paddingAngle, 0);
}

// Test 6: All-zero and empty arrays produce empty state (hasData=false, slices=[])
{
  const allZero = prepareStorageDonutSlices([
    { storageType: 'FRESH', revenue: 0, percentage: 0 },
    { storageType: 'FROZEN', revenue: 0, percentage: 0 },
    { storageType: 'AMBIENT', revenue: 0, percentage: 0 },
  ]);
  assert.equal(allZero.hasData, false);
  assert.equal(allZero.slices.length, 0);
  assert.equal(allZero.totalRevenue, 0);

  const empty = prepareStorageDonutSlices([]);
  assert.equal(empty.hasData, false);
  assert.equal(empty.slices.length, 0);
  assert.equal(empty.legendItems.length, 0);
}

console.log('PASS: revenue channel palette, unstacked mapping, and series totals verified');
