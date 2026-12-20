'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  Power,
  QrCode,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { branchesApi, paymentsApi } from '@/services';
import { useAuthStore } from '@/stores';
import { getLocalizedBranchName, useTranslation } from '@/i18n';
import {
  AdminListShell,
  BranchSelect,
  ConfirmDialog,
  EmptyState,
  PortalDataTable,
  PortalPageHeader,
  type DataTableColumn,
} from '@/components/common';
import { BranchPaymentConfigModal } from './BranchPaymentConfigModal';
import { ConfirmManualPaymentModal } from './ConfirmManualPaymentModal';
import { formatCurrencyVND, formatDateTime } from '@/utils/format';
import { getApiErrorMessage } from '@/utils/error';
import { maskBankAccountNumber } from '@/utils/vietQr';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import type {
  AdminBranchPaymentConfigRow,
  Order,
  PendingTransferOrder,
} from '@/types';

export interface PaymentsManagementBoardProps {
  mode: 'ADMIN' | 'MANAGER';
}

export function PaymentsManagementBoard({ mode }: PaymentsManagementBoardProps) {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const [activeTab, setActiveTab] = useState<'CONFIGS' | 'PENDING'>(
    mode === 'ADMIN' ? 'CONFIGS' : 'PENDING'
  );
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [editingBranchRow, setEditingBranchRow] =
    useState<AdminBranchPaymentConfigRow | null>(null);
  const [deletingBranchRow, setDeletingBranchRow] =
    useState<AdminBranchPaymentConfigRow | null>(null);
  const [confirmingOrder, setConfirmingOrder] = useState<Order | null>(null);

  const { data: branches = [] } = useQuery({
    queryKey: ['branches', locale],
    queryFn: () => branchesApi.getBranches(locale),
    enabled: mode === 'ADMIN',
  });

  const {
    data: branchConfigs = [],
    isLoading: loadingConfigs,
    isFetching: fetchingConfigs,
    refetch: refetchConfigs,
  } = useQuery({
    queryKey: ['admin-branch-payment-configs'],
    queryFn: () => paymentsApi.listAdminBranchConfigs(),
    enabled: mode === 'ADMIN',
  });

  const {
    data: pendingTransfers = [],
    isLoading: loadingPending,
    isFetching: fetchingPending,
    refetch: refetchPending,
  } = useQuery({
    queryKey: [
      'pending-transfers',
      mode,
      mode === 'ADMIN' ? branchFilter : user?.branchId || 'OWN',
    ],
    queryFn: () =>
      paymentsApi.listPendingTransfers({
        branchId: mode === 'ADMIN' && branchFilter !== 'ALL' ? branchFilter : undefined,
        autoSweepExpired: true,
      }),
    refetchInterval: 15_000,
  });

  useRealtimeEvent(
    [
      REALTIME_EVENTS.ORDER_CREATED,
      REALTIME_EVENTS.ORDER_UPDATED,
      REALTIME_EVENTS.BRANCH_UPDATED,
    ],
    () => {
      queryClient.invalidateQueries({ queryKey: ['pending-transfers'] });
      if (mode === 'ADMIN') {
        queryClient.invalidateQueries({ queryKey: ['admin-branch-payment-configs'] });
      }
    }
  );

  const toggleMutation = useMutation({
    mutationFn: ({ branchId, isEnabled }: { branchId: string; isEnabled: boolean }) =>
      paymentsApi.toggleBranchConfig(branchId, isEnabled),
    onSuccess: () => {
      toast.success(t.vietQr.configToggledToast);
      queryClient.invalidateQueries({ queryKey: ['admin-branch-payment-configs'] });
      queryClient.invalidateQueries({ queryKey: ['branch-qr-availability'] });
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Failed to toggle VietQR status'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (branchId: string) => paymentsApi.deleteBranchConfig(branchId),
    onSuccess: () => {
      toast.success(t.vietQr.configDeletedToast);
      setDeletingBranchRow(null);
      queryClient.invalidateQueries({ queryKey: ['admin-branch-payment-configs'] });
      queryClient.invalidateQueries({ queryKey: ['branch-qr-availability'] });
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Failed to remove branch payment config'));
    },
  });

  const configColumns: DataTableColumn<AdminBranchPaymentConfigRow>[] = useMemo(
    () => [
      {
        key: 'branch',
        header: t.vietQr.colBranch,
        render: (row) => (
          <div>
            <p className="font-bold text-[#231812] text-xs sm:text-sm">{row.branchName}</p>
            {row.region && (
              <span className="text-[11px] text-stone-500">{row.region}</span>
            )}
          </div>
        ),
      },
      {
        key: 'bank',
        header: t.vietQr.colBank,
        className: 'whitespace-nowrap text-xs',
        render: (row) =>
          row.config ? (
            <div>
              <p className="font-bold text-[#231812]">
                {row.config.bankName || row.config.bankCode} ({row.config.bankCode})
              </p>
              <span className="font-mono text-[11px] text-stone-500">
                BIN: {row.config.bankBin}
              </span>
            </div>
          ) : (
            <span className="text-stone-400">—</span>
          ),
      },
      {
        key: 'maskedAccount',
        header: t.vietQr.colMaskedAccount,
        className: 'whitespace-nowrap font-mono text-xs font-bold text-[#231812]',
        render: (row) =>
          row.config
            ? maskBankAccountNumber(
                row.config.maskedAccountNumber || row.config.accountNumber
              )
            : '—',
      },
      {
        key: 'holder',
        header: t.vietQr.colAccountHolder,
        className: 'font-mono text-xs text-stone-700',
        render: (row) => row.config?.accountName || '—',
      },
      {
        key: 'status',
        header: t.vietQr.colQrStatus,
        className: 'whitespace-nowrap',
        render: (row) => {
          if (!row.hasConfig || !row.config) {
            return (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200 text-stone-600 text-[11px] font-bold">
                {t.vietQr.statusNotConfigured}
              </span>
            );
          }
          const enabled = row.vietQrEnabled && row.config.isEnabled;
          return (
            <button
              type="button"
              disabled={toggleMutation.isPending}
              onClick={() =>
                toggleMutation.mutate({
                  branchId: row.branchId,
                  isEnabled: !enabled,
                })
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold transition-colors cursor-pointer ${
                enabled
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <Power className="w-3 h-3" aria-hidden="true" />
              <span>
                {enabled ? t.vietQr.statusEnabled : t.vietQr.statusDisabled}
              </span>
            </button>
          );
        },
      },
      {
        key: 'audit',
        header: t.vietQr.colUpdatedAudit,
        className: 'whitespace-nowrap text-[11px] text-stone-500',
        render: (row) =>
          row.config?.updatedAt ? (
            <div>
              <p className="font-mono">
                {formatDateTime(row.config.updatedAt, locale)}
              </p>
              {row.config.updatedBy?.fullName && (
                <p className="text-stone-400">{row.config.updatedBy.fullName}</p>
              )}
            </div>
          ) : (
            <span className="text-stone-400">—</span>
          ),
      },
      {
        key: 'actions',
        header: locale === 'en' ? 'Actions' : 'Thao Tác',
        headerClassName: 'text-right',
        className: 'text-right whitespace-nowrap',
        render: (row) => (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEditingBranchRow(row)}
              className="h-8 px-3 rounded-lg bg-[#231812] hover:bg-[#F37021] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>
                {row.hasConfig ? t.vietQr.editConfigBtn : t.vietQr.configureBtn}
              </span>
            </button>
            {row.hasConfig && (
              <button
                type="button"
                aria-label={t.vietQr.deleteConfigBtn}
                title={t.vietQr.deleteConfigBtn}
                onClick={() => setDeletingBranchRow(row)}
                className="h-8 w-8 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 inline-flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ),
      },
    ],
    [t, locale, toggleMutation]
  );

  const pendingColumns: DataTableColumn<PendingTransferOrder>[] = useMemo(
    () => [
      {
        key: 'orderCode',
        header: locale === 'en' ? 'Order / Memo' : 'Mã Đơn (Nội Dung CK)',
        className: 'whitespace-nowrap',
        render: (row) => (
          <div>
            <p className="font-mono text-xs font-black text-[#F37021]">{row.orderCode}</p>
            <span className="text-[11px] text-stone-400 flex items-center gap-1 mt-0.5">
              <Clock className="w-3 h-3" />
              {formatDateTime(row.createdAt, locale)}
            </span>
          </div>
        ),
      },
      {
        key: 'customer',
        header: locale === 'en' ? 'Customer' : 'Khách Hàng',
        render: (row) => (
          <div className="text-xs">
            <p className="font-bold text-[#231812]">
              {row.shippingAddress?.recipientName || row.user?.fullName || '—'}
            </p>
            <p className="font-mono text-[11px] text-stone-500">
              {row.shippingAddress?.phone || row.customerPhone || ''}
            </p>
          </div>
        ),
      },
      {
        key: 'branch',
        header: t.vietQr.colBranch,
        className: 'whitespace-nowrap text-xs font-semibold text-[#231812]',
        render: (row) =>
          row.branch ? getLocalizedBranchName(row.branch, locale) : '—',
      },
      {
        key: 'method',
        header: locale === 'en' ? 'Method' : 'Hình Thức',
        className: 'whitespace-nowrap',
        render: (row) => (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-[#B45309] font-mono text-[11px] font-bold">
            {row.paymentMethod}
          </span>
        ),
      },
      {
        key: 'amount',
        header: locale === 'en' ? 'Expected Amount' : 'Số Tiền Cần Nhận',
        headerClassName: 'text-right',
        className: 'text-right whitespace-nowrap font-black text-[#231812] tabular-nums',
        render: (row) => formatCurrencyVND(row.totalAmount, locale),
      },
      {
        key: 'expiresAt',
        header: locale === 'en' ? 'Hold Until' : 'Hạn Giữ Đơn',
        className: 'whitespace-nowrap text-[11px] font-mono text-stone-500',
        render: (row) =>
          row.paymentExpiresAt ? formatDateTime(row.paymentExpiresAt, locale) : '—',
      },
      {
        key: 'actions',
        header: locale === 'en' ? 'Confirm' : 'Đối Soát',
        headerClassName: 'text-right',
        className: 'text-right whitespace-nowrap',
        render: (row) => (
          <button
            type="button"
            onClick={() => setConfirmingOrder(row)}
            className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{t.vietQr.confirmPaymentBtn}</span>
          </button>
        ),
      },
    ],
    [t, locale]
  );

  const isRefreshing =
    activeTab === 'CONFIGS' ? fetchingConfigs : fetchingPending;

  return (
    <AdminListShell
      header={
        <PortalPageHeader
          compact
          badge={t.vietQr.adminBadge}
          title={
            mode === 'ADMIN'
              ? t.vietQr.adminTitle
              : t.vietQr.tabPendingTransfers
          }
          description={t.vietQr.adminDesc}
          icon={<QrCode className="w-6 h-6" />}
          rightSlot={
            <button
              type="button"
              disabled={isRefreshing}
              onClick={() =>
                activeTab === 'CONFIGS' ? refetchConfigs() : refetchPending()
              }
              className="h-10 px-3.5 rounded-xl bg-white border border-stone-200 text-xs font-bold text-[#231812] hover:border-[#F37021] hover:text-[#F37021] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              />
              <span>{locale === 'en' ? 'Refresh' : 'Làm mới'}</span>
            </button>
          }
        />
      }
      toolbar={
        <div className="bg-white rounded-2xl border border-black/5 p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {mode === 'ADMIN' && (
              <button
                type="button"
                onClick={() => setActiveTab('CONFIGS')}
                className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'CONFIGS'
                    ? 'bg-[#231812] text-white'
                    : 'bg-[#F8F7F4] text-stone-600 hover:text-[#231812]'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>
                  {t.vietQr.tabBranchConfigs} ({branchConfigs.length})
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('PENDING')}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'PENDING'
                  ? 'bg-[#231812] text-white'
                  : 'bg-[#F8F7F4] text-stone-600 hover:text-[#231812]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {t.vietQr.tabPendingTransfers} ({pendingTransfers.length})
              </span>
            </button>
          </div>

          {mode === 'ADMIN' && activeTab === 'PENDING' && (
            <div className="w-full sm:w-64">
              <BranchSelect
                branches={branches}
                value={branchFilter}
                onValueChange={setBranchFilter}
                allValue="ALL"
                allLabel={locale === 'en' ? 'All branches' : 'Tất cả chi nhánh'}
              />
            </div>
          )}
        </div>
      }
    >
      {mode === 'ADMIN' && activeTab === 'CONFIGS' ? (
        <PortalDataTable
          fillHeight
          stickyHeader
          columns={configColumns}
          data={branchConfigs}
          keyExtractor={(row) => row.branchId}
          isLoading={loadingConfigs}
          emptyState={
            <EmptyState
              icon={<Building2 className="w-7 h-7" />}
              title={
                locale === 'en' ? 'No branches found' : 'Chưa có chi nhánh nào'
              }
              description=""
            />
          }
        />
      ) : (
        <PortalDataTable
          fillHeight
          stickyHeader
          columns={pendingColumns}
          data={pendingTransfers}
          keyExtractor={(row) => row.id}
          isLoading={loadingPending}
          emptyState={
            <EmptyState
              icon={<CheckCircle2 className="w-7 h-7" />}
              title={t.vietQr.pendingEmptyTitle}
              description={t.vietQr.pendingEmptyDesc}
            />
          }
        />
      )}

      <BranchPaymentConfigModal
        branchId={editingBranchRow?.branchId || null}
        branchName={editingBranchRow?.branchName}
        initialRow={editingBranchRow}
        onClose={() => setEditingBranchRow(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingBranchRow)}
        title={t.vietQr.deleteConfigConfirmTitle}
        subtitle={deletingBranchRow?.branchName}
        description={t.vietQr.deleteConfigConfirmDesc}
        confirmLabel={t.vietQr.deleteConfigBtn}
        variant="danger"
        isPending={deleteMutation.isPending}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeletingBranchRow(null);
        }}
        onConfirm={() => {
          if (deletingBranchRow) {
            deleteMutation.mutate(deletingBranchRow.branchId);
          }
        }}
      />

      <ConfirmManualPaymentModal
        order={confirmingOrder}
        onClose={() => setConfirmingOrder(null)}
      />
    </AdminListShell>
  );
}

export default PaymentsManagementBoard;
