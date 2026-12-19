'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Copy,
  Eye,
  KeyRound,
  Loader2,
  Mail,
  MessageSquareQuote,
  MessageSquareText,
  Package,
  Phone,
  Save,
  Search,
  User,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  AdminListShell,
  EmptyState,
  PortalDataTable,
  PortalModal,
  PortalPageHeader,
  TablePagination,
  type DataTableColumn,
} from '@/components/common';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { b2bRfqApi } from '@/services/b2bRfqService';
import { useAuthStore } from '@/stores/auth.store';
import { useTranslation } from '@/i18n';
import { getApiErrorMessage } from '@/utils/error';
import { formatDateTime, formatNumber } from '@/utils/format';
import type {
  ApproveB2bRfqResponse,
  B2bRfq,
  B2bRfqStatus,
  BusinessType,
  UpdateB2bRfqStatusInput,
} from '@/types';
import { getDefaultHomeRouteForRole } from '@/utils/roleRouting';
import {
  B2B_RFQ_STATUSES as RFQ_STATUSES,
  B2B_RFQ_STATUS_BADGE_STYLES as STATUS_BADGE_STYLES,
  B2B_RFQ_STATUS_DOT_COLORS as STATUS_DOT_COLORS,
} from '@/constants/b2bRfq';
import { REALTIME_EVENTS } from '@/lib/realtimeHelpers';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';

const BUSINESS_TYPE_BADGE_STYLES: Record<BusinessType, string> = {
  CAFE: 'bg-amber-50 text-amber-800 border-amber-200',
  HOTEL: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  RESTAURANT: 'bg-orange-50 text-[#B45309] border-orange-200',
  DISTRIBUTOR: 'bg-teal-50 text-teal-700 border-teal-200',
  OTHER: 'bg-stone-100 text-stone-700 border-stone-200',
};

export function AdminB2bRfqView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isHydrated } = useAuthStore();
  const { t, locale } = useTranslation();

  const [statusFilter, setStatusFilter] = useState<'ALL' | B2bRfqStatus>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedRfq, setSelectedRfq] = useState<B2bRfq | null>(null);
  const [draftStatus, setDraftStatus] = useState<B2bRfqStatus>('NEW');
  const [draftAdminNote, setDraftAdminNote] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [approveResult, setApproveResult] = useState<ApproveB2bRfqResponse | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim().toLowerCase());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      router.push('/login?redirect=/admin/b2b-rfq');
      return;
    }
    if (user.role !== 'ADMIN') {
      router.push(
        getDefaultHomeRouteForRole(user.role, Boolean(user.mustChangePassword))
      );
    }
  }, [isHydrated, user, router]);

  const {
    data: rfqsRes,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['admin-b2b-rfq', statusFilter, debouncedSearch, page, pageSize],
    queryFn: () =>
      b2bRfqApi.getAllPaged({
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        search: debouncedSearch || undefined,
        page,
        limit: pageSize,
      }),
    enabled: Boolean(isHydrated && user?.role === 'ADMIN'),
    placeholderData: (prev) => prev,
  });
  const rfqs = rfqsRes?.data ?? [];
  const rfqsMeta = rfqsRes?.meta;

  useRealtimeEvent(
    [REALTIME_EVENTS.B2B_CREATED, REALTIME_EVENTS.B2B_UPDATED],
    (_payload, eventName) => {
      queryClient.invalidateQueries({ queryKey: ['admin-b2b-rfq'] });
      if (eventName === REALTIME_EVENTS.B2B_CREATED) {
        toast.info(t.realtime.newB2bToast);
      }
    },
    { enabled: Boolean(isHydrated && user?.role === 'ADMIN') }
  );

  useEffect(() => {
    if (isError && error) {
      toast.error(getApiErrorMessage(error, t.b2bRfq.loadError));
    }
  }, [isError, error, t.b2bRfq.loadError]);

  const updateStatusMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateB2bRfqStatusInput;
    }) => b2bRfqApi.updateStatus(id, payload),
    onMutate: ({ id }) => {
      setUpdatingId(id);
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-b2b-rfq'] });
      setSelectedRfq((prev) =>
        prev && prev.id === updated.id
          ? {
              ...prev,
              status: updated.status,
              adminNote: updated.adminNote ?? prev.adminNote,
            }
          : prev
      );
      toast.success(
        `${t.b2bRfq.statusUpdateSuccess}: ${t.b2bRfq.statuses[updated.status]}`
      );
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, t.b2bRfq.statusUpdateError));
    },
    onSettled: () => {
      setUpdatingId(null);
    },
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, adminNote }: { id: string; adminNote?: string }) =>
      b2bRfqApi.approve(id, { adminNote }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-b2b-rfq'] });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setApproveResult(res);
      const updatedRfq = res.rfq ?? res.data;
      setSelectedRfq((prev) =>
        prev
          ? {
              ...prev,
              ...(updatedRfq || {}),
              status: updatedRfq?.status ?? 'WON',
              adminNote:
                updatedRfq?.adminNote ?? (draftAdminNote.trim() || prev.adminNote),
            }
          : prev
      );
      setDraftStatus(updatedRfq?.status ?? 'WON');
      toast.success(t.staffPortal.b2bApproveSuccess);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, t.b2bRfq.statusUpdateError));
    },
  });

  const statusCounts: Record<'ALL' | B2bRfqStatus, number> = {
    ALL: rfqsMeta?.statusCounts?.ALL ?? rfqs.length,
    NEW: rfqsMeta?.statusCounts?.NEW ?? 0,
    CONTACTED: rfqsMeta?.statusCounts?.CONTACTED ?? 0,
    QUOTED: rfqsMeta?.statusCounts?.QUOTED ?? 0,
    WON: rfqsMeta?.statusCounts?.WON ?? 0,
    COMPLETED: rfqsMeta?.statusCounts?.COMPLETED ?? 0,
    LOST: rfqsMeta?.statusCounts?.LOST ?? 0,
    CANCELLED: rfqsMeta?.statusCounts?.CANCELLED ?? 0,
  };

  const filteredRfqs = rfqs;
  const paginatedRfqs = rfqs;
  const safePage = rfqsMeta?.page ?? page;

  const getBusinessTypeLabel = (type: string) =>
    t.b2bRfq.businessTypes[type as BusinessType] || type;

  const getBusinessTypeBadgeStyle = (type: string) =>
    BUSINESS_TYPE_BADGE_STYLES[type as BusinessType] ||
    BUSINESS_TYPE_BADGE_STYLES.OTHER;

  const handleOpenDetail = (row: B2bRfq) => {
    setSelectedRfq(row);
    setDraftStatus(row.status);
    setDraftAdminNote(row.adminNote || '');
    setApproveResult(null);
  };

  const handleCloseDetail = () => {
    if (updatingId || approveMutation.isPending) return;
    setSelectedRfq(null);
    setApproveResult(null);
  };

  const handleSaveModal = () => {
    if (!selectedRfq) return;
    updateStatusMutation.mutate({
      id: selectedRfq.id,
      payload: {
        status: draftStatus,
        adminNote: draftAdminNote.trim(),
      },
    });
  };

  const columns: DataTableColumn<B2bRfq>[] = [
    {
      key: 'company',
      header: t.b2bRfq.colCompany,
      className: 'px-3 py-3.5 min-w-[168px]',
      render: (row) => (
        <div className="space-y-1">
          <p className="font-bold text-[#231812]">{row.companyName}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {row.rfqCode ? (
              <span className="px-2 py-0.5 rounded-md bg-[#231812] text-white text-[10px] font-mono font-bold">
                {row.rfqCode}
              </span>
            ) : null}
            {row.adminNote && row.adminNote.trim() ? (
              <span
                title={row.adminNote}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold"
              >
                <MessageSquareQuote className="w-3 h-3 text-[#F37021]" />
                <span>adminNote</span>
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: t.b2bRfq.colContact,
      className: 'px-3 py-3.5 min-w-[164px]',
      render: (row) => (
        <div className="space-y-0.5 text-xs">
          <p className="font-bold text-[#231812]">{row.contactName}</p>
          <p className="text-stone-600 font-medium">{row.phone}</p>
          <p className="text-stone-500 truncate max-w-[164px]" title={row.email}>{row.email}</p>
        </div>
      ),
    },
    {
      key: 'businessType',
      header: t.b2bRfq.colBusinessType,
      className: 'px-3 py-3.5 min-w-[132px]',
      render: (row) => (
        <span
          className={`inline-flex items-center px-2 py-1 rounded-full border text-[11px] font-bold leading-tight ${getBusinessTypeBadgeStyle(row.businessType)}`}
        >
          {getBusinessTypeLabel(row.businessType)}
        </span>
      ),
    },
    {
      key: 'expectedVolume',
      header: t.b2bRfq.colVolume,
      className: 'px-3 py-3.5 min-w-[118px] text-xs font-semibold text-[#231812]',
      render: (row) => row.expectedVolume || t.b2bRfq.notProvided,
    },
    {
      key: 'productInterests',
      header: t.b2bRfq.colProducts,
      className: 'px-3 py-3.5 min-w-[168px]',
      render: (row) => {
        const items = row.productInterests || [];
        if (items.length === 0) {
          return <span className="text-xs text-stone-400">{t.b2bRfq.notProvided}</span>;
        }
        return (
          <div className="flex flex-wrap gap-1">
            {items.slice(0, 2).map((name) => (
              <span
                key={name}
                className="px-2 py-0.5 rounded-md bg-orange-50/80 border border-orange-200/70 text-[#9A3412] text-[11px] font-semibold"
              >
                {name}
              </span>
            ))}
            {items.length > 2 ? (
              <span className="px-2 py-0.5 rounded-md bg-[#231812] text-white text-[11px] font-bold">
                +{items.length - 2}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: t.b2bRfq.colStatus,
      className: 'px-3 py-3.5 w-[152px]',
      render: (row) => {
        const isRowUpdating = updatingId === row.id;
        return (
          <Select
            value={row.status}
            disabled={isRowUpdating}
            onValueChange={(value) => {
              const nextStatus = value as B2bRfqStatus;
              if (nextStatus !== row.status) {
                updateStatusMutation.mutate({
                  id: row.id,
                  payload: {
                    status: nextStatus,
                    ...(row.adminNote !== undefined && row.adminNote !== null
                      ? { adminNote: row.adminNote }
                      : {}),
                  },
                });
              }
            }}
          >
            <SelectTrigger
              className={`!h-7 w-[140px] rounded-full border text-xs font-semibold px-2.5 shadow-none ${STATUS_BADGE_STYLES[row.status]}`}
            >
              <span className="truncate">{t.b2bRfq.statuses[row.status]}</span>
            </SelectTrigger>
            <SelectContent>
              {RFQ_STATUSES.map((st) => (
                <SelectItem key={st} value={st}>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE_STYLES[st]}`}
                  >
                    {t.b2bRfq.statuses[st]}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      },
    },
    {
      key: 'createdAt',
      header: t.b2bRfq.colCreatedAt,
      className: 'px-3 py-3.5 whitespace-nowrap text-[11px] text-stone-500 font-medium',
      render: (row) => formatDateTime(row.createdAt, locale),
    },
    {
      key: 'actions',
      header: t.b2bRfq.colActions,
      headerClassName: 'text-right',
      className: 'px-3 py-3.5 text-right whitespace-nowrap',
      render: (row) => (
        <button
          type="button"
          onClick={() => handleOpenDetail(row)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 bg-white hover:border-[#F37021] hover:text-[#F37021] text-xs font-bold text-stone-700 transition-colors cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{t.b2bRfq.viewDetailsBtn}</span>
        </button>
      ),
    },
  ];

  const isModalSaving = Boolean(
    (selectedRfq && updatingId === selectedRfq.id) || approveMutation.isPending
  );
  const canApproveRfq = Boolean(
    selectedRfq &&
      selectedRfq.status !== 'WON' &&
      selectedRfq.status !== 'COMPLETED' &&
      selectedRfq.status !== 'CANCELLED'
  );
  const approvedEmail =
    approveResult?.account?.email ??
    approveResult?.user?.email ??
    selectedRfq?.email;
  const approvedTempPassword =
    approveResult?.account?.tempPassword ?? approveResult?.tempPassword;
  const approvedTempExpiry =
    approveResult?.account?.tempPasswordExpiresAt ??
    approveResult?.user?.tempPasswordExpiresAt ??
    approveResult?.tempPasswordExpiresAt;

  return (
    <PortalShell roleMode="ADMIN">
      <AdminListShell
        header={
          <PortalPageHeader
            compact
            badge={t.b2bRfq.adminBadge}
            title={t.b2bRfq.adminTitle}
            description={t.b2bRfq.adminDesc}
            icon={<Briefcase className="w-6 h-6" />}
            rightSlot={
              <div className="px-4 py-2 rounded-xl bg-[#FAF5EE] border border-[#EFE4D8] text-xs font-bold text-[#231812] whitespace-nowrap">
                {formatNumber(rfqsMeta?.total ?? filteredRfqs.length)} {t.b2bRfq.totalSuffix}
              </div>
            }
          />
        }
        toolbar={
          <div className="bg-white rounded-2xl p-3 sm:p-4 border border-black/5 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 xl:pb-0">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                  statusFilter === 'ALL'
                    ? 'bg-[#231812] text-white border-[#231812]'
                    : 'bg-[#F8F7F4] text-stone-600 border-transparent hover:border-stone-200'
                }`}
              >
                {t.b2bRfq.filterAll} ({formatNumber(statusCounts.ALL)})
              </button>

              {RFQ_STATUSES.map((st) => {
                const active = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setStatusFilter(st);
                      setPage(1);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F37021] text-white border-[#F37021]'
                        : 'bg-[#F8F7F4] text-stone-600 border-transparent hover:border-stone-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        active ? 'bg-white' : STATUS_DOT_COLORS[st]
                      }`}
                    />
                    <span>
                      {t.b2bRfq.statuses[st]} ({formatNumber(statusCounts[st])})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full xl:w-80 shrink-0">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t.b2bRfq.searchPlaceholder}
                className="h-9 sm:h-10 w-full pl-9 pr-4 rounded-xl bg-[#F8F7F4] border border-black/5 text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>
          </div>
        }
      >
        <PortalDataTable
          fillHeight
          stickyHeader
          columns={columns}
          data={paginatedRfqs}
          keyExtractor={(row) => row.id}
          isLoading={isLoading}
          loadingRows={6}
          emptyState={
            <EmptyState
              icon={<Briefcase className="w-6 h-6" />}
              title={t.b2bRfq.emptyTitle}
              description={t.b2bRfq.emptyDesc}
            />
          }
          footer={
            <TablePagination
              currentPage={safePage}
              totalItems={rfqsMeta?.total ?? filteredRfqs.length}
              pageSize={pageSize}
              totalPagesOverride={rfqsMeta?.totalPages}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              itemLabel={locale === 'en' ? 'requests' : 'yêu cầu'}
            />
          }
        />
      </AdminListShell>

      {/* Detail & Client Reply Modal */}
        <PortalModal
          open={Boolean(selectedRfq)}
          onOpenChange={(open) => {
            if (!open) handleCloseDetail();
          }}
          title={t.b2bRfq.modalTitle}
          description={t.b2bRfq.modalSubtitle}
          icon={<Briefcase className="w-5 h-5" />}
          maxWidth="2xl"
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2.5 w-full">
              <div>
                {canApproveRfq && selectedRfq ? (
                  <button
                    type="button"
                    disabled={isModalSaving}
                    onClick={() =>
                      approveMutation.mutate({
                        id: selectedRfq.id,
                        adminNote: draftAdminNote.trim() || undefined,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                  >
                    {approveMutation.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {approveMutation.isPending
                        ? t.staffPortal.b2bApprovingBtn
                        : t.staffPortal.b2bApproveBtn}
                    </span>
                  </button>
                ) : null}
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isModalSaving}
                  onClick={handleCloseDetail}
                  className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
                >
                  {t.b2bRfq.closeBtn}
                </button>
                <button
                  type="button"
                  disabled={isModalSaving}
                  onClick={handleSaveModal}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#F37021] hover:bg-[#D95D14] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  {isModalSaving && !approveMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isModalSaving && !approveMutation.isPending
                      ? t.b2bRfq.savingChangesBtn
                      : t.b2bRfq.saveChangesBtn}
                  </span>
                </button>
              </div>
            </div>
          }
        >
          {selectedRfq ? (
            <div className="space-y-5">
              {approveResult ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-2 text-xs text-emerald-950">
                  <div className="flex items-center gap-2 font-extrabold text-emerald-800">
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span>{t.staffPortal.b2bApproveResultTitle}</span>
                  </div>
                  <div className="space-y-1">
                    {approvedEmail && (
                      <p>
                        Email: <strong className="font-mono">{approvedEmail}</strong>
                      </p>
                    )}
                    {approvedTempPassword && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{t.staffPortal.b2bTempPasswordLabel}</span>
                        <code className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 font-mono font-black text-emerald-900">
                          {approvedTempPassword}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(approvedTempPassword);
                            toast.success(
                              locale === 'en'
                                ? 'Temporary password copied!'
                                : 'Đã sao chép mật khẩu tạm!'
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-700 text-white font-bold hover:bg-emerald-800 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{locale === 'en' ? 'Copy' : 'Sao chép'}</span>
                        </button>
                      </div>
                    )}
                    {approvedTempExpiry && (
                      <p className="text-[11px] text-emerald-700">
                        {t.changePassword.tempExpiryPrefix}{' '}
                        <strong>{formatDateTime(approvedTempExpiry, locale)}</strong>
                      </p>
                    )}
                  </div>
                </div>
              ) : null}

              {/* Header highlight */}
              <div className="p-4 rounded-2xl bg-[#FAF5EE] border border-[#EFE4D8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#7A6356] flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#F37021]" />
                    <span>{t.b2bRfq.colCompany}</span>
                  </p>
                  <p className="text-lg font-black text-[#231812] break-words [overflow-wrap:anywhere]">
                    {selectedRfq.companyName}
                  </p>
                  {selectedRfq.rfqCode ? (
                    <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#231812] text-white text-xs font-mono font-bold">
                      {selectedRfq.rfqCode}
                    </span>
                  ) : null}
                </div>

                <div className="min-w-[190px] space-y-1">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#7A6356]">
                    {t.b2bRfq.colStatus}
                  </label>
                  <Select
                    value={draftStatus}
                    disabled={isModalSaving}
                    onValueChange={(value) => setDraftStatus(value as B2bRfqStatus)}
                  >
                    <SelectTrigger
                      className={`!h-9 w-full rounded-full border text-xs font-semibold px-3 shadow-none ${STATUS_BADGE_STYLES[draftStatus]}`}
                    >
                      <span className="truncate">
                        {t.b2bRfq.statuses[draftStatus]}
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      {RFQ_STATUSES.map((st) => (
                        <SelectItem key={st} value={st}>
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE_STYLES[st]}`}
                          >
                            {t.b2bRfq.statuses[st]}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Contact & Business metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/70 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" />
                    {t.b2bRfq.contactNameLabel}
                  </p>
                  <p className="font-bold text-[#231812]">{selectedRfq.contactName}</p>
                </div>

                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/70 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5" />
                    {t.b2bRfq.colBusinessType}
                  </p>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-bold ${getBusinessTypeBadgeStyle(selectedRfq.businessType)}`}
                  >
                    {getBusinessTypeLabel(selectedRfq.businessType)}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/70 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" />
                    {t.b2bRfq.phoneLabel}
                  </p>
                  <a
                    href={`tel:${selectedRfq.phone}`}
                    className="font-bold text-[#F37021] hover:underline inline-block"
                  >
                    {selectedRfq.phone}
                  </a>
                </div>

                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/70 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    {t.b2bRfq.emailLabel}
                  </p>
                  <a
                    href={`mailto:${selectedRfq.email}`}
                    className="font-bold text-[#F37021] hover:underline break-all inline-block"
                  >
                    {selectedRfq.email}
                  </a>
                </div>

                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/70 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    {t.b2bRfq.colVolume}
                  </p>
                  <p className="font-bold text-[#231812]">
                    {selectedRfq.expectedVolume || t.b2bRfq.notProvided}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/70 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    {t.b2bRfq.submittedAtLabel}
                  </p>
                  <p className="font-bold text-[#231812]">
                    {formatDateTime(selectedRfq.createdAt, locale)}
                  </p>
                </div>
              </div>

              {/* Requested Specific Products (items from BE-2) */}
              {selectedRfq.items && selectedRfq.items.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#4A3B32] flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-[#F37021]" />
                    <span>
                      {t.b2bQuote.rfqItemsHeading} ({selectedRfq.items.length})
                    </span>
                  </p>
                  <div className="rounded-2xl border border-[#EFE4D8] bg-[#FDFBF7] divide-y divide-[#EFE4D8] overflow-hidden">
                    {selectedRfq.items.map((item) => {
                      const prodName = item.product
                        ? locale === 'en' && item.product.nameEn
                          ? item.product.nameEn
                          : item.product.name
                        : item.productId;
                      return (
                        <div
                          key={item.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-[#231812] truncate">{prodName}</p>
                            {item.product?.sku && (
                              <span className="font-mono text-[11px] text-stone-500">
                                SKU: {item.product.sku}
                              </span>
                            )}
                          </div>
                          {item.quantity ? (
                            <span className="px-2.5 py-1 rounded-full bg-orange-50 border border-orange-200 text-[#B45309] font-extrabold tabular-nums shrink-0">
                              × {formatNumber(item.quantity)} {t.b2bQuote.qtyUnitShort}
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Product Interests */}
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#4A3B32] flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-[#F37021]" />
                  {t.b2bRfq.colProducts}
                </p>
                {selectedRfq.productInterests &&
                selectedRfq.productInterests.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {selectedRfq.productInterests.map((item) => (
                      <span
                        key={item}
                        className="px-3 py-1 rounded-full bg-orange-50 border border-orange-200 text-xs font-bold text-[#B45309] break-words [overflow-wrap:anywhere] max-w-full"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-stone-500">{t.b2bRfq.notProvided}</p>
                )}
              </div>

              {/* Partner Notes */}
              <div className="space-y-1.5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#4A3B32] flex items-center gap-1.5">
                  <MessageSquareText className="w-3.5 h-3.5 text-[#F37021]" />
                  {t.b2bRfq.notesLabel}
                </p>
                <div className="p-3.5 rounded-xl bg-[#FDFBF7] border border-[#EFE4D8] text-sm text-[#231812] whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
                  {selectedRfq.notes?.trim() || t.b2bRfq.notProvided}
                </div>
              </div>

              {/* Editable Admin Note (Reply / Quote sent back to B2B customer) */}
              <div className="space-y-2 pt-2 border-t border-stone-200/80">
                <label
                  htmlFor="admin-rfq-note"
                  className="text-xs font-extrabold uppercase tracking-wider text-[#B45309] flex items-center gap-1.5"
                >
                  <MessageSquareQuote className="w-4 h-4 text-[#F37021]" />
                  <span>{t.b2bRfq.adminNoteLabel}</span>
                </label>
                <textarea
                  id="admin-rfq-note"
                  rows={4}
                  value={draftAdminNote}
                  disabled={isModalSaving}
                  onChange={(e) => setDraftAdminNote(e.target.value)}
                  placeholder={t.b2bRfq.adminNotePlaceholder}
                  className="w-full p-3.5 rounded-xl border border-amber-200 bg-amber-50/30 text-sm font-medium text-[#231812] placeholder:text-[#A38E80] focus:outline-none focus:ring-2 focus:ring-[#F37021]/25 focus:border-[#F37021] focus:bg-white transition-all resize-y"
                />
              </div>
            </div>
          ) : null}
        </PortalModal>
    </PortalShell>
  );
}

export default AdminB2bRfqView;
