'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Link2, Search, CheckCircle2 } from 'lucide-react';
import { paymentsApi } from '@/services';
import { SEARCH_DEBOUNCE_MS, useDebounce } from '@/hooks/useDebounce';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';
import { useTranslation } from '@/i18n';
import {
  EmptyState,
  FilterPills,
  IconActionButton,
  PortalDataTable,
  PortalDialog,
  TablePagination,
  type DataTableColumn,
} from '@/components/common';
import { PAYOS_UNMATCHED_STATUS_STYLES } from '@/constants/status';
import { formatCurrencyVND, formatDateTime } from '@/utils/format';
import { getApiErrorMessage } from '@/utils/error';
import type {
  PayosUnmatchedPayment,
  PayosUnmatchedStatus,
} from '@/types/payment';

type StatusFilter = 'ALL' | PayosUnmatchedStatus;

export function PayosUnmatchedPanel() {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput.trim(), SEARCH_DEBOUNCE_MS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [assigningRow, setAssigningRow] = useState<PayosUnmatchedPayment | null>(null);
  const [targetOrderId, setTargetOrderId] = useState('');

  const { data: res, isLoading } = useQuery({
    queryKey: ['payos-unmatched', statusFilter, debouncedSearch, page, pageSize],
    queryFn: () =>
      paymentsApi.listPayosUnmatched({
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        search: debouncedSearch || undefined,
        page,
        limit: pageSize,
      }),
    placeholderData: (prev) => prev,
  });

  const rows = res?.data ?? [];
  const meta = res?.meta;

  const assignMutation = useMutation({
    mutationFn: ({ unmatchedId, orderId }: { unmatchedId: string; orderId: string }) =>
      paymentsApi.assignPayosUnmatched(unmatchedId, orderId),
    onSuccess: (result) => {
      toast.success(
        `${t.payos.assignSuccessToast} (${result.order.orderCode})`
      );
      setAssigningRow(null);
      setTargetOrderId('');
      queryClient.invalidateQueries({ queryKey: ['payos-unmatched'] });
      queryClient.invalidateQueries({ queryKey: ['portal-orders'] });
      queryClient.invalidateQueries({ queryKey: ['portal-shell-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview-analytics'] });
      queryClient.invalidateQueries({ queryKey: ['branch-overview-analytics'] });
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, t.payos.assignErrorFallback));
    },
  });

  useTrackGlobalLoading(assignMutation.isPending);

  const statusLabelMap: Record<PayosUnmatchedStatus, string> = useMemo(
    () => ({
      UNMATCHED: t.payos.unmatchedStatusUnmatched,
      ASSIGNED: t.payos.unmatchedStatusAssigned,
      IGNORED: t.payos.unmatchedStatusIgnored,
    }),
    [t]
  );

  const columns: DataTableColumn<PayosUnmatchedPayment>[] = useMemo(
    () => [
      {
        key: 'reference',
        header: t.payos.colReference,
        className: 'whitespace-nowrap',
        render: (row) => (
          <div className="space-y-0.5">
            <p className="font-mono text-xs font-semibold text-stone-900">
              {row.reference}
            </p>
            {row.orderCode ? (
              <span className="text-[11px] font-mono text-stone-500 block">
                payOS #{row.orderCode}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        key: 'amount',
        header: t.payos.colAmount,
        headerClassName: 'text-right',
        className: 'text-right whitespace-nowrap font-semibold text-stone-900 tabular-nums',
        render: (row) => formatCurrencyVND(row.amount, locale),
      },
      {
        key: 'description',
        header: t.payos.colDescription,
        className: 'text-xs text-stone-700 max-w-[220px] truncate',
        render: (row) => row.description || '—',
      },
      {
        key: 'reason',
        header: t.payos.colReason,
        className: 'text-xs font-mono text-stone-600 whitespace-nowrap',
        render: (row) => row.reason,
      },
      {
        key: 'time',
        header: t.payos.colTime,
        className: 'text-xs text-stone-500 whitespace-nowrap font-mono',
        render: (row) =>
          formatDateTime(row.transactionDateTime || row.createdAt, locale),
      },
      {
        key: 'status',
        header: t.payos.colStatus,
        className: 'whitespace-nowrap',
        render: (row) => (
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              PAYOS_UNMATCHED_STATUS_STYLES[row.status]
            }`}
          >
            {statusLabelMap[row.status] ?? row.status}
          </span>
        ),
      },
      {
        key: 'actions',
        header: t.payos.colAssign,
        stickyRight: true,
        headerClassName: 'text-right',
        className: 'text-right whitespace-nowrap',
        render: (row) =>
          row.status === 'UNMATCHED' ? (
            <div className="inline-flex items-center justify-end">
              <IconActionButton
                icon={<Link2 className="w-3.5 h-3.5" aria-hidden="true" />}
                label={t.payos.assignActionLabel}
                tone="primary"
                disabled={assignMutation.isPending}
                onClick={() => {
                  setAssigningRow(row);
                  setTargetOrderId('');
                }}
              />
            </div>
          ) : row.assignedOrder ? (
            <span className="font-mono text-[11px] text-emerald-700">
              {row.assignedOrder.orderCode}
            </span>
          ) : (
            <span className="text-stone-400">—</span>
          ),
      },
    ],
    [t, locale, statusLabelMap, assignMutation.isPending]
  );

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningRow || assignMutation.isPending) return;
    const trimmed = targetOrderId.trim();
    if (!trimmed) {
      toast.error(
        locale === 'en' ? 'Please enter an order ID.' : 'Vui lòng nhập orderId.'
      );
      return;
    }
    assignMutation.mutate({
      unmatchedId: assigningRow.id,
      orderId: trimmed,
    });
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col gap-3">
      <div className="bg-white rounded-2xl border border-black/5 p-3 sm:p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <FilterPills<StatusFilter>
          value={statusFilter}
          onChange={(next) => {
            setStatusFilter(next);
            setPage(1);
          }}
          items={[
            {
              id: 'ALL',
              label: t.payos.unmatchedStatusAll,
              count: meta?.statusCounts?.ALL,
            },
            {
              id: 'UNMATCHED',
              label: t.payos.unmatchedStatusUnmatched,
              count: meta?.statusCounts?.UNMATCHED,
            },
            {
              id: 'ASSIGNED',
              label: t.payos.unmatchedStatusAssigned,
              count: meta?.statusCounts?.ASSIGNED,
            },
            {
              id: 'IGNORED',
              label: t.payos.unmatchedStatusIgnored,
              count: meta?.statusCounts?.IGNORED,
            },
          ]}
        />

        <div className="relative w-full sm:w-64 shrink-0">
          <Search
            className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder={t.payos.unmatchedSearchPlaceholder}
            className="h-9 w-full pl-9 pr-3 rounded-xl bg-stone-50 border border-black/5 text-xs focus:outline-none focus:bg-white focus:border-orange-500"
          />
        </div>
      </div>

      <PortalDataTable
        fillHeight
        stickyHeader
        columns={columns}
        data={rows}
        keyExtractor={(row, idx) => row.id || row.reference || `unmatched-${idx}`}
        isLoading={isLoading}
        emptyState={
          <EmptyState
            icon={<CheckCircle2 className="w-7 h-7" aria-hidden="true" />}
            title={t.payos.unmatchedEmptyTitle}
            description={t.payos.unmatchedEmptyDesc}
          />
        }
        footer={
          <TablePagination
            currentPage={meta?.page ?? page}
            totalItems={meta?.total ?? rows.length}
            pageSize={pageSize}
            totalPagesOverride={meta?.totalPages}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            itemLabel={locale === 'en' ? 'transactions' : 'giao dịch'}
          />
        }
      />

      {/* Manual Assign Dialog (NO Ignored action — BE has no endpoint for IGNORE) */}
      <PortalDialog
        open={Boolean(assigningRow)}
        onOpenChange={(open) => {
          if (!open && !assignMutation.isPending) {
            setAssigningRow(null);
            setTargetOrderId('');
          }
        }}
        title={t.payos.assignModalTitle}
        description={t.payos.assignModalDesc}
        maxWidth="md"
        formId="assign-payos-unmatched-form"
        submitLabel={t.payos.assignSubmitBtn}
        isPending={assignMutation.isPending}
      >
        {assigningRow && (
          <form
            id="assign-payos-unmatched-form"
            onSubmit={handleAssignSubmit}
            className="space-y-4 text-xs sm:text-sm"
          >
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-stone-500">{t.payos.colReference}</dt>
                <dd className="font-mono font-semibold text-stone-900">
                  {assigningRow.reference}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-stone-500">{t.payos.colAmount}</dt>
                <dd className="font-semibold text-orange-700 tabular-nums">
                  {formatCurrencyVND(assigningRow.amount, locale)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-stone-500">{t.payos.colDescription}</dt>
                <dd className="text-stone-700">{assigningRow.description || '—'}</dd>
              </div>
            </dl>

            <div>
              <label
                htmlFor="payos-assign-order-id"
                className="block text-xs font-medium text-stone-700 mb-1.5"
              >
                {t.payos.assignOrderIdLabel}
              </label>
              <input
                id="payos-assign-order-id"
                type="text"
                required
                value={targetOrderId}
                onChange={(e) => setTargetOrderId(e.target.value)}
                placeholder={t.payos.assignOrderIdPlaceholder}
                className="h-10 w-full px-3 rounded-xl border border-stone-300 font-mono text-xs focus:outline-none focus:border-orange-500"
              />
            </div>
          </form>
        )}
      </PortalDialog>
    </div>
  );
}

export default PayosUnmatchedPanel;
