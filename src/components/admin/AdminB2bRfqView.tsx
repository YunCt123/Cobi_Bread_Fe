'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { SEARCH_DEBOUNCE_MS, useDebounce } from '@/hooks/useDebounce';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Briefcase,
  Copy,
  Eye,
  Loader2,
  Search,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  AdminListShell,
  EmptyState,
  FilterPills,
  IconActionButton,
  PortalDataTable,
  PortalSheet,
  PortalPageHeader,
  TablePagination,
  type DataTableColumn,
} from '@/components/common';
import { Separator } from '@/components/ui/separator';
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
  B2B_RFQ_STATUS_DOT_COLORS,
} from '@/constants/b2bRfq';
import { REALTIME_EVENTS } from '@/lib/realtimeHelpers';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';

const BUSINESS_TYPE_BADGE_STYLES: Record<BusinessType, string> = {
  CAFE: 'bg-amber-50 text-amber-800 border-amber-200',
  HOTEL: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  RESTAURANT: 'bg-orange-50 text-[#B45309] border-orange-200',
  DISTRIBUTOR: 'bg-teal-50 text-teal-700 border-teal-200',
  OTHER: 'bg-stone-100 text-stone-700 border-stone-200',
};

export function AdminB2bRfqView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightParam = searchParams.get('highlight')?.trim() || '';
  const queryClient = useQueryClient();
  const { user, isHydrated } = useAuthStore();
  const { t, locale } = useTranslation();

  const [statusFilter, setStatusFilter] = useState<'ALL' | B2bRfqStatus>('ALL');
  const [searchDraft, setSearchDraft] = useState({
    base: highlightParam,
    value: highlightParam,
  });
  const searchInput =
    searchDraft.base === highlightParam ? searchDraft.value : highlightParam;
  const setSearchInput = (val: string) =>
    setSearchDraft({ base: highlightParam, value: val });
  const debouncedSearch = useDebounce(
    searchInput.trim().toLowerCase(),
    SEARCH_DEBOUNCE_MS
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [rawSelectedRfq, setSelectedRfq] = useState<B2bRfq | null>(null);
  const [dismissedHighlight, setDismissedHighlight] = useState<string>('');
  const [draftStatusOverride, setDraftStatusOverride] = useState<B2bRfqStatus | null>(null);
  const [draftAdminNoteOverride, setDraftAdminNoteOverride] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [approveResult, setApproveResult] = useState<ApproveB2bRfqResponse | null>(null);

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

  const selectedRfq = useMemo(() => {
    if (rawSelectedRfq) return rawSelectedRfq;
    if (highlightParam && dismissedHighlight !== highlightParam) {
      return (
        rfqs.find(
          (r) =>
            r.id === highlightParam ||
            (r.rfqCode && r.rfqCode.toLowerCase() === highlightParam.toLowerCase())
        ) ?? null
      );
    }
    return null;
  }, [rawSelectedRfq, rfqs, highlightParam, dismissedHighlight]);

  const draftStatus: B2bRfqStatus =
    draftStatusOverride ?? selectedRfq?.status ?? 'NEW';
  const draftAdminNote: string =
    draftAdminNoteOverride ?? selectedRfq?.adminNote ?? '';
  const setDraftStatus = (val: B2bRfqStatus) => setDraftStatusOverride(val);
  const setDraftAdminNote = (val: string) => setDraftAdminNoteOverride(val);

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
    setDraftStatusOverride(row.status);
    setDraftAdminNoteOverride(row.adminNote || '');
    setApproveResult(null);
  };

  const handleCloseDetail = () => {
    if (updatingId || approveMutation.isPending) return;
    setSelectedRfq(null);
    setDraftStatusOverride(null);
    setDraftAdminNoteOverride(null);
    if (highlightParam) setDismissedHighlight(highlightParam);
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
      className: 'px-3 py-3.5 min-w-[180px]',
      render: (row) => (
        <div className="space-y-1">
          <p className="font-bold text-[#231812]">{row.companyName}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {row.rfqCode ? (
              <span className="font-mono text-[11px] font-semibold text-stone-500">
                {row.rfqCode}
              </span>
            ) : null}
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${getBusinessTypeBadgeStyle(row.businessType)}`}
            >
              {getBusinessTypeLabel(row.businessType)}
            </span>
            {row.adminNote && row.adminNote.trim() ? (
              <span
                title={row.adminNote}
                className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold"
              >
                {locale === 'en' ? 'Replied' : 'Đã phản hồi'}
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: t.b2bRfq.colContact,
      className: 'px-3 py-3.5 min-w-[156px]',
      render: (row) => (
        <div className="space-y-0.5 text-xs">
          <p className="font-semibold text-[#231812]">{row.contactName}</p>
          <p className="text-stone-600 font-mono text-[11px]">{row.phone}</p>
          <p className="text-stone-400 truncate max-w-[170px]" title={row.email}>{row.email}</p>
        </div>
      ),
    },
    {
      key: 'productInterests',
      header: `${t.b2bRfq.colVolume} / ${t.b2bRfq.colProducts}`,
      className: 'px-3 py-3.5 min-w-[170px]',
      render: (row) => {
        const items = row.productInterests || [];
        return (
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#231812]">
              {row.expectedVolume || t.b2bRfq.notProvided}
            </p>
            {items.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {items.slice(0, 2).map((name) => (
                  <span
                    key={name}
                    className="px-2 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-700 text-[10px] font-semibold"
                  >
                    {name}
                  </span>
                ))}
                {items.length > 2 ? (
                  <span className="px-1.5 py-0.5 rounded-full bg-stone-200 text-stone-700 text-[10px] font-semibold">
                    +{items.length - 2}
                  </span>
                ) : null}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: t.b2bRfq.colStatus,
      className: 'px-3 py-3.5 w-[148px]',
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
              className={`!h-8 w-[150px] rounded-full border text-xs font-semibold px-2.5 shadow-none hover:brightness-[0.98] ${STATUS_BADGE_STYLES[row.status]}`}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${B2B_RFQ_STATUS_DOT_COLORS[row.status]}`}
                  aria-hidden="true"
                />
                <span className="truncate">{t.b2bRfq.statuses[row.status]}</span>
              </span>
            </SelectTrigger>
            <SelectContent className="!w-[204px] min-w-[204px]">
              {RFQ_STATUSES.map((st) => (
                <SelectItem key={st} value={st}>
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${B2B_RFQ_STATUS_DOT_COLORS[st]}`}
                    aria-hidden="true"
                  />
                  <span className="whitespace-nowrap">{t.b2bRfq.statuses[st]}</span>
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
      stickyRight: true,
      headerClassName: 'text-right',
      className: 'px-3 py-3.5 text-right whitespace-nowrap',
      render: (row) => (
        <div className="inline-flex items-center justify-end">
          <IconActionButton
            icon={<Eye className="w-3.5 h-3.5" />}
            label={t.b2bRfq.viewDetailsBtn}
            tone="neutral"
            onClick={() => handleOpenDetail(row)}
          />
        </div>
      ),
    },
  ];

  const isModalSaving = Boolean(
    (selectedRfq && updatingId === selectedRfq.id) || approveMutation.isPending
  );
  useTrackGlobalLoading(
    updateStatusMutation.isPending || approveMutation.isPending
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
            <FilterPills<'ALL' | B2bRfqStatus>
              value={statusFilter}
              onChange={(next) => {
                setStatusFilter(next);
                setPage(1);
              }}
              items={[
                {
                  id: 'ALL',
                  label: t.b2bRfq.filterAll,
                  count: statusCounts.ALL,
                },
                ...RFQ_STATUSES.map((st) => ({
                  id: st,
                  label: t.b2bRfq.statuses[st],
                  count: statusCounts[st],
                })),
              ]}
            />

            <div className="relative w-full xl:w-80 shrink-0">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(1);
                }}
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

      {/* Detail & Client Reply Slide-over Sheet (aligned with Order Detail drawer) */}
      <PortalSheet
        open={Boolean(selectedRfq)}
        onOpenChange={(open) => {
          if (!open) handleCloseDetail();
        }}
        title={selectedRfq?.companyName || t.b2bRfq.modalTitle}
        description={selectedRfq?.rfqCode ? `${selectedRfq.rfqCode} • ${t.b2bRfq.modalSubtitle}` : t.b2bRfq.modalSubtitle}
        headerExtra={
          selectedRfq ? (
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGE_STYLES[selectedRfq.status]}`}
            >
              {t.b2bRfq.statuses[selectedRfq.status]}
            </span>
          ) : undefined
        }
        maxWidth="xl"
        isPending={isModalSaving}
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
                  className="inline-flex h-9 items-center gap-1.5 px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 text-emerald-800 text-xs font-bold transition-colors cursor-pointer"
                >
                  {approveMutation.isPending && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {approveMutation.isPending
                      ? t.staffPortal.b2bApprovingBtn
                      : t.staffPortal.b2bApproveBtn}
                  </span>
                </button>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isModalSaving}
                onClick={handleCloseDetail}
                className="h-9 px-4 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
              >
                {t.b2bRfq.closeBtn}
              </button>
              <button
                type="button"
                disabled={isModalSaving}
                onClick={handleSaveModal}
                className="inline-flex h-9 items-center gap-1.5 px-4 rounded-xl bg-[#F37021] hover:bg-[#D95D14] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {isModalSaving && !approveMutation.isPending && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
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
          <div className="space-y-5 text-xs sm:text-sm">
            {approveResult ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2 text-xs text-emerald-950">
                <p className="font-bold text-emerald-800">
                  {t.staffPortal.b2bApproveResultTitle}
                </p>
                <div className="space-y-1">
                  {approvedEmail && (
                    <p>
                      Email: <strong className="font-mono">{approvedEmail}</strong>
                    </p>
                  )}
                  {approvedTempPassword && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{t.staffPortal.b2bTempPasswordLabel}</span>
                      <code className="px-2 py-0.5 rounded bg-white border border-emerald-200 font-mono font-bold text-emerald-900">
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
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-700 text-white font-bold hover:bg-emerald-800 cursor-pointer"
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

            {/* Status selector */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-stone-500">
                  {t.b2bRfq.colStatus}
                </p>
                <p className="text-[11px] text-stone-400">
                  {formatDateTime(selectedRfq.createdAt, locale)}
                </p>
              </div>
              <div className="w-full sm:w-52">
                <Select
                  value={draftStatus}
                  disabled={isModalSaving}
                  onValueChange={(value) => setDraftStatus(value as B2bRfqStatus)}
                >
                  <SelectTrigger
                    className="!h-9 w-full rounded-xl border-stone-200 bg-white text-xs font-medium px-3 shadow-none hover:border-orange-300"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 truncate">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${B2B_RFQ_STATUS_DOT_COLORS[draftStatus]}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {t.b2bRfq.statuses[draftStatus]}
                      </span>
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {RFQ_STATUSES.map((st) => (
                      <SelectItem key={st} value={st}>
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${B2B_RFQ_STATUS_DOT_COLORS[st]}`}
                          aria-hidden="true"
                        />
                        <span className="whitespace-nowrap">{t.b2bRfq.statuses[st]}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Separator />

            {/* Flat 2-column contact & business details (replaces 6 nested boxes) */}
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-xs">
              <div>
                <dt className="text-stone-500 mb-0.5">{t.b2bRfq.contactNameLabel}</dt>
                <dd className="font-semibold text-[#231812]">{selectedRfq.contactName}</dd>
              </div>
              <div>
                <dt className="text-stone-500 mb-0.5">{t.b2bRfq.colBusinessType}</dt>
                <dd>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${getBusinessTypeBadgeStyle(selectedRfq.businessType)}`}
                  >
                    {getBusinessTypeLabel(selectedRfq.businessType)}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-stone-500 mb-0.5">{t.b2bRfq.phoneLabel}</dt>
                <dd>
                  <a
                    href={`tel:${selectedRfq.phone}`}
                    className="font-semibold font-mono text-[#231812] hover:text-[#F37021] hover:underline"
                  >
                    {selectedRfq.phone}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-stone-500 mb-0.5">{t.b2bRfq.emailLabel}</dt>
                <dd>
                  <a
                    href={`mailto:${selectedRfq.email}`}
                    className="font-semibold text-[#231812] hover:text-[#F37021] hover:underline break-all"
                  >
                    {selectedRfq.email}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-stone-500 mb-0.5">{t.b2bRfq.colVolume}</dt>
                <dd className="font-semibold text-[#231812]">
                  {selectedRfq.expectedVolume || t.b2bRfq.notProvided}
                </dd>
              </div>
              <div>
                <dt className="text-stone-500 mb-0.5">{t.b2bRfq.submittedAtLabel}</dt>
                <dd className="font-mono text-stone-700">
                  {formatDateTime(selectedRfq.createdAt, locale)}
                </dd>
              </div>
            </dl>

            {/* Requested Specific Products */}
            {selectedRfq.items && selectedRfq.items.length > 0 ? (
              <>
                <Separator />
                <div className="space-y-2.5">
                  <p className="text-xs font-bold text-[#231812]">
                    {t.b2bQuote.rfqItemsHeading} ({selectedRfq.items.length})
                  </p>
                  <div className="divide-y divide-stone-100 border-y border-stone-200">
                    {selectedRfq.items.map((item) => {
                      const prodName = item.product
                        ? locale === 'en' && item.product.nameEn
                          ? item.product.nameEn
                          : item.product.name
                        : item.productId;
                      return (
                        <div
                          key={item.id}
                          className="py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#231812] truncate">{prodName}</p>
                            {item.product?.sku && (
                              <span className="font-mono text-[11px] text-stone-500">
                                {item.product.sku}
                              </span>
                            )}
                          </div>
                          {item.quantity ? (
                            <span className="font-bold tabular-nums text-[#231812] shrink-0">
                              × {formatNumber(item.quantity)} {t.b2bQuote.qtyUnitShort}
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : null}

            <Separator />

            {/* Product Interests */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#231812]">
                {t.b2bRfq.colProducts}
              </p>
              {selectedRfq.productInterests &&
              selectedRfq.productInterests.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedRfq.productInterests.map((item) => (
                    <span
                      key={item}
                      className="px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-xs font-medium text-stone-700 break-words [overflow-wrap:anywhere] max-w-full"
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
              <p className="text-xs font-bold text-[#231812]">
                {t.b2bRfq.notesLabel}
              </p>
              <p className="text-xs sm:text-sm text-stone-700 whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
                {selectedRfq.notes?.trim() || t.b2bRfq.notProvided}
              </p>
            </div>

            <Separator />

            {/* Editable Admin Note (Reply / Quote sent back to B2B customer) */}
            <div className="space-y-2">
              <label
                htmlFor="admin-rfq-note"
                className="block text-xs font-bold text-[#231812]"
              >
                {t.b2bRfq.adminNoteLabel}
              </label>
              <textarea
                id="admin-rfq-note"
                rows={4}
                value={draftAdminNote}
                disabled={isModalSaving}
                onChange={(e) => setDraftAdminNote(e.target.value)}
                placeholder={t.b2bRfq.adminNotePlaceholder}
                className="w-full p-3 rounded-xl border border-stone-200 bg-white text-xs sm:text-sm text-[#231812] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#F37021]/20 focus:border-[#F37021] transition-all resize-y"
              />
            </div>
          </div>
        ) : null}
      </PortalSheet>
    </PortalShell>
  );
}

export default AdminB2bRfqView;
