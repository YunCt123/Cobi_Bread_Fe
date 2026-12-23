'use client';

import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  CATEGORY_DONUT_COLORS,
  DASHBOARD_CHART_COLORS,
  DashboardChartTooltip,
  REVENUE_CHANNEL_COLORS,
  formatCompactVndAxis,
} from '@/components/admin/DashboardChartPrimitives';
import { normalizeRevenueChartSeries } from '@/utils/dashboardCharts';
import type { AnalyticsRevenueSource } from '@/types';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function AdminRevenueAreaChart({
  data,
  hasChannelSeries,
  source,
  activeSourceLabel,
  locale,
  sourceLabels,
}: {
  data: any[];
  hasChannelSeries: boolean;
  source: AnalyticsRevenueSource;
  activeSourceLabel: string;
  locale: 'vi' | 'en';
  sourceLabels: { retail: string; pos: string; b2b: string };
}) {
  const normalizedData = React.useMemo(() => normalizeRevenueChartSeries(data), [data]);

  const singleColor =
    source === 'pos'
      ? REVENUE_CHANNEL_COLORS.pos
      : source === 'b2b'
      ? REVENUE_CHANNEL_COLORS.b2b
      : source === 'retail'
      ? REVENUE_CHANNEL_COLORS.retail
      : REVENUE_CHANNEL_COLORS.all;

  const singleGradId =
    source === 'pos'
      ? 'url(#cobiPosGrad)'
      : source === 'b2b'
      ? 'url(#cobiB2bGrad)'
      : source === 'retail'
      ? 'url(#cobiRetailGrad)'
      : 'url(#cobiAllGrad)';

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={normalizedData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
        <defs>
          <linearGradient id="cobiAllGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={REVENUE_CHANNEL_COLORS.all} stopOpacity={0.22} />
            <stop offset="95%" stopColor={REVENUE_CHANNEL_COLORS.all} stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="cobiRetailGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={REVENUE_CHANNEL_COLORS.retail} stopOpacity={0.26} />
            <stop offset="95%" stopColor={REVENUE_CHANNEL_COLORS.retail} stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="cobiPosGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={REVENUE_CHANNEL_COLORS.pos} stopOpacity={0.24} />
            <stop offset="95%" stopColor={REVENUE_CHANNEL_COLORS.pos} stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="cobiB2bGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={REVENUE_CHANNEL_COLORS.b2b} stopOpacity={0.24} />
            <stop offset="95%" stopColor={REVENUE_CHANNEL_COLORS.b2b} stopOpacity={0.02} />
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
          minTickGap={20}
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
              currencyKeys={[
                'revenue',
                'paidRevenue',
                'retailRevenue',
                'posRevenue',
                'b2bRevenue',
              ]}
              unitSuffix={locale === 'en' ? 'orders' : 'đơn'}
              showTotalLabel={locale === 'en' ? 'Total' : 'Tổng'}
            />
          }
        />
        <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
        {hasChannelSeries ? (
          <>
            {/* Unstacked linear series so b2b=0 always renders flat on y=0 and zero overshoot peaks appear */}
            <Area
              type="monotone"
              dataKey="retailRevenue"
              name={sourceLabels.retail}
              stroke={REVENUE_CHANNEL_COLORS.retail}
              strokeWidth={2}
              activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: REVENUE_CHANNEL_COLORS.retail }}
              fill="url(#cobiRetailGrad)"
            />
            <Area
              type="monotone"
              dataKey="posRevenue"
              name={sourceLabels.pos}
              stroke={REVENUE_CHANNEL_COLORS.pos}
              strokeWidth={2}
              activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: REVENUE_CHANNEL_COLORS.pos }}
              fill="url(#cobiPosGrad)"
            />
            <Area
              type="monotone"
              dataKey="b2bRevenue"
              name={sourceLabels.b2b}
              stroke={REVENUE_CHANNEL_COLORS.b2b}
              strokeWidth={2}
              activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: REVENUE_CHANNEL_COLORS.b2b }}
              fill="url(#cobiB2bGrad)"
            />
          </>
        ) : (
          <Area
            type="monotone"
            dataKey="revenue"
            name={
              source === 'all'
                ? locale === 'en'
                  ? 'Total Revenue'
                  : 'Tổng doanh thu'
                : `${locale === 'en' ? 'Revenue' : 'Doanh thu'} (${activeSourceLabel})`
            }
            stroke={singleColor}
            strokeWidth={2.5}
            activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff', fill: singleColor }}
            fillOpacity={1}
            fill={singleGradId}
          />
        )}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function AdminBranchBarChart({
  data,
  locale,
  branchId,
  onSelectBranch,
}: {
  data: any[];
  locale: 'vi' | 'en';
  branchId: string;
  onSelectBranch: (id: string) => void;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 6, right: 20, left: 8, bottom: 6 }}>
        <CartesianGrid
          strokeDasharray="3 3"
          horizontal={false}
          stroke={DASHBOARD_CHART_COLORS.grid}
        />
        <XAxis
          type="number"
          tick={{ fontSize: 11, fill: DASHBOARD_CHART_COLORS.axis }}
          tickLine={false}
          axisLine={{ stroke: DASHBOARD_CHART_COLORS.grid }}
          tickFormatter={formatCompactVndAxis}
        />
        <YAxis
          type="category"
          dataKey={locale === 'en' ? 'branchNameEn' : 'branchName'}
          width={118}
          tick={{ fontSize: 11, fill: '#231812', fontWeight: 600 }}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v) => {
            const s = String(v ?? '');
            return s.length > 16 ? `${s.slice(0, 15)}…` : s;
          }}
        />
        <Tooltip
          content={
            <DashboardChartTooltip
              currencyKeys={['revenue']}
              unitSuffix={locale === 'en' ? 'orders' : 'đơn'}
            />
          }
        />
        <Bar
          dataKey="revenue"
          name={locale === 'en' ? 'Revenue' : 'Doanh thu'}
          fill={DASHBOARD_CHART_COLORS.primary}
          cursor="pointer"
          onClick={(entry) => {
            const id = (entry as unknown as { branchId?: string })?.branchId;
            if (id && branchId === 'all') onSelectBranch(id);
          }}
          radius={[0, 8, 8, 0]}
          barSize={20}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function AdminCategoryDonutChart({
  data,
  locale,
}: {
  data: any[];
  locale: 'vi' | 'en';
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={data}
          dataKey="revenue"
          nameKey={locale === 'en' ? 'nameEn' : 'name'}
          cx="50%"
          cy="50%"
          innerRadius={50}
          outerRadius={80}
          paddingAngle={3}
          stroke="#ffffff"
          strokeWidth={2}
        >
          {data.map((entry, idx) => (
            <Cell
              key={entry.categoryId || idx}
              fill={CATEGORY_DONUT_COLORS[idx % CATEGORY_DONUT_COLORS.length]}
            />
          ))}
        </Pie>
        <Tooltip content={<DashboardChartTooltip currencyKeys={['revenue']} />} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function AdminTrafficLineChart({
  data,
  locale,
}: {
  data: any[];
  locale: 'vi' | 'en';
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 10, right: 14, left: 2, bottom: 4 }}>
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
          minTickGap={20}
        />
        <YAxis
          yAxisId="left"
          tick={{ fontSize: 11, fill: DASHBOARD_CHART_COLORS.violet }}
          tickLine={false}
          axisLine={false}
          width={42}
          allowDecimals={false}
        />
        <YAxis
          yAxisId="right"
          orientation="right"
          tick={{ fontSize: 11, fill: DASHBOARD_CHART_COLORS.primary }}
          tickLine={false}
          axisLine={false}
          width={38}
          allowDecimals={false}
        />
        <Tooltip content={<DashboardChartTooltip currencyKeys={[]} />} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
        <Line
          yAxisId="left"
          type="monotone"
          dataKey="visitors"
          name={locale === 'en' ? 'Visitors' : 'Lượt truy cập'}
          stroke={DASHBOARD_CHART_COLORS.violet}
          strokeWidth={2.5}
          dot={{ r: 2.5 }}
          activeDot={{ r: 5 }}
        />
        <Line
          yAxisId="right"
          type="monotone"
          dataKey="orders"
          name={locale === 'en' ? 'Orders' : 'Đơn hàng'}
          stroke={DASHBOARD_CHART_COLORS.primary}
          strokeWidth={2.5}
          dot={{ r: 2.5 }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
