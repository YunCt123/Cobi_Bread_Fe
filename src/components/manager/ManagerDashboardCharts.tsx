'use client';

import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  DASHBOARD_CHART_COLORS,
  DashboardChartTooltip,
  formatCompactVndAxis,
} from '@/components/admin/DashboardChartPrimitives';
import {
  prepareStorageDonutSlices,
  type StorageDonutInputItem,
} from '@/utils/dashboardCharts';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function ManagerRevenueAreaChart({
  data,
  locale,
}: {
  data: any[];
  locale: 'vi' | 'en';
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
        <defs>
          <linearGradient id="branchRevGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={DASHBOARD_CHART_COLORS.primary} stopOpacity={0.32} />
            <stop offset="95%" stopColor={DASHBOARD_CHART_COLORS.primary} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid
          strokeDasharray="3 3"
          vertical={false}
          stroke={DASHBOARD_CHART_COLORS.grid}
        />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: DASHBOARD_CHART_COLORS.axis }}
          tickLine={false}
          axisLine={{ stroke: DASHBOARD_CHART_COLORS.grid }}
          minTickGap={16}
        />
        <YAxis
          tick={{ fontSize: 11, fill: DASHBOARD_CHART_COLORS.axis }}
          tickLine={false}
          axisLine={false}
          width={52}
          tickFormatter={formatCompactVndAxis}
        />
        <Tooltip
          content={
            <DashboardChartTooltip
              currencyKeys={['revenue', 'paidRevenue']}
              unitSuffix={locale === 'en' ? 'orders' : 'đơn'}
            />
          }
        />
        <Area
          type="monotone"
          dataKey="revenue"
          name={locale === 'en' ? 'Revenue' : 'Doanh thu'}
          stroke={DASHBOARD_CHART_COLORS.primary}
          strokeWidth={2.5}
          activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
          fill="url(#branchRevGrad)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function ManagerStorageDonutChart({
  data,
  locale,
}: {
  data: StorageDonutInputItem[];
  locale: 'vi' | 'en';
}) {
  const { slices, paddingAngle } = React.useMemo(
    () => prepareStorageDonutSlices(data),
    [data]
  );

  if (slices.length === 0) return null;

  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={slices}
          dataKey="revenue"
          nameKey={locale === 'en' ? 'labelEn' : 'labelVi'}
          cx="50%"
          cy="50%"
          innerRadius={50}
          outerRadius={80}
          paddingAngle={paddingAngle}
          stroke="#ffffff"
          strokeWidth={2}
          isAnimationActive={false}
        >
          {slices.map((entry) => (
            <Cell key={entry.storageType} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip content={<DashboardChartTooltip currencyKeys={['revenue']} />} />
      </PieChart>
    </ResponsiveContainer>
  );
}
