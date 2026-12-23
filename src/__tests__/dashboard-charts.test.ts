import assert from 'node:assert/strict';
import {
  REVENUE_CHANNEL_COLORS,
  computeRevenueSeriesTotals,
  normalizeRevenueChartSeries,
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

console.log('PASS: revenue channel palette, unstacked mapping, and series totals verified');
