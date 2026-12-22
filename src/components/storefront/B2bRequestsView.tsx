'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';
import { toast } from 'sonner';
import {
  Award,
  Ban,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  FileSpreadsheet,
  Loader2,
  LogIn,
  MessageSquareQuote,
  Package,
  PhoneCall,
  Search,
  Send,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { b2bRfqApi } from '@/services/b2bRfqService';
import { B2B_RFQ_STATUSES, B2B_RFQ_STATUS_BADGE_STYLES as STATUS_BADGE_MAP } from '@/constants/b2bRfq';
import { B2bSubNav } from '@/components/storefront/B2bSubNav';
import { FilterPills, PortalAlertDialog, EmptyState } from '@/components/common';
import { useAuthStore } from '@/stores/auth.store';
import { useMounted } from '@/hooks/useMounted';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { useTranslation } from '@/i18n';
import { getApiErrorMessage } from '@/utils/error';
import { formatDateTime } from '@/utils/format';
import type { B2bRfq, B2bRfqStatus, BusinessType } from '@/types';

const PIPELINE_STEPS: Exclude<B2bRfqStatus, 'LOST' | 'CANCELLED'>[] = [
  'NEW',
  'CONTACTED',
  'QUOTED',
  'WON',
  'COMPLETED',
];

function RfqProgressBar({ status }: { status: B2bRfqStatus }) {
  const { t } = useTranslation();

  if (status === 'LOST' || status === 'CANCELLED') {
    const isCancelled = status === 'CANCELLED';
    return (
      <div
        className={`rounded-2xl border p-3.5 flex items-center gap-3 text-xs ${
          isCancelled
            ? 'border-stone-200 bg-stone-50 text-stone-700'
            : 'border-rose-200 bg-rose-50/80 text-rose-800'
        }`}
      >
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
            isCancelled
              ? 'bg-stone-200/80 text-stone-600'
              : 'bg-rose-100 text-rose-600'
          }`}
        >
          {isCancelled ? <Ban className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
        </div>
        <div>
          <p className="font-bold">{t.b2bRfq.statuses[status]}</p>
          <p className="text-[11px] opacity-80 mt-0.5">
            {t.b2bRfq.progressSteps[status]}
          </p>
        </div>
      </div>
    );
  }

  const currentIndex = Math.max(0, PIPELINE_STEPS.indexOf(status));

  const icons = {
    NEW: Clock,
    CONTACTED: PhoneCall,
    QUOTED: FileSpreadsheet,
    WON: CheckCircle2,
    COMPLETED: Award,
  };

  return (
    <div className="rounded-2xl border border-[#EFE4D8] bg-[#FAF7F2]/70 p-3 sm:p-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {PIPELINE_STEPS.map((step, idx) => {
          const StepIcon = icons[step];
          const isCompleted = idx <= currentIndex;
          const isCurrent = idx === currentIndex;

          return (
            <div
              key={step}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 border transition-all ${
                isCurrent
                  ? step === 'COMPLETED'
                    ? 'border-indigo-400 bg-indigo-50/70 shadow-xs text-indigo-950'
                    : 'border-[#F37021] bg-white shadow-xs text-[#231812]'
                  : isCompleted
                  ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                  : 'border-transparent bg-white/60 text-stone-400'
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                  isCurrent
                    ? step === 'COMPLETED'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-[#F37021] text-white'
                    : isCompleted
                    ? 'bg-emerald-600 text-white'
                    : 'bg-stone-200/80 text-stone-500'
                }`}
              >
                <StepIcon className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider opacity-60">
                  {idx + 1}/{PIPELINE_STEPS.length}
                </p>
                <p className="text-xs font-bold truncate">
                  {t.b2bRfq.progressSteps[step]}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface B2bRfqCardProps {
  rfq: B2bRfq;
  canCancel?: boolean;
  onRequestCancel?: (rfq: B2bRfq) => void;
}

function B2bRfqCard({ rfq, canCancel = false, onRequestCancel }: B2bRfqCardProps) {
  const { t, locale } = useTranslation();
  const [copied, setCopied] = useState(false);

  const codeDisplay = rfq.rfqCode || rfq.id;
  const businessTypeLabel =
    t.b2bRfq.businessTypes[rfq.businessType as BusinessType] || rfq.businessType;
  const hasAdminNote = Boolean(rfq.adminNote && rfq.adminNote.trim().length > 0);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeDisplay);
      setCopied(true);
      toast.success(t.b2bRfq.copiedCodeToast);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t.b2bRfq.trackNotFoundError);
    }
  };

  return (
    <article className="rounded-3xl bg-white border border-[#EFE4D8] p-5 sm:p-6 shadow-2xs space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#F4ECE3] pb-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#231812] text-white text-xs font-mono font-bold">
              <span>{codeDisplay}</span>
              <button
                type="button"
                onClick={handleCopy}
                title={t.b2bRfq.copyCodeBtn}
                className="text-orange-300 hover:text-white transition-colors cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </span>

            <span
              className={`px-3 py-1 rounded-full text-xs font-bold border ${STATUS_BADGE_MAP[rfq.status]}`}
            >
              {t.b2bRfq.statuses[rfq.status]}
            </span>

            <span className="px-2.5 py-1 rounded-full bg-orange-50 border border-orange-200/80 text-[#B45309] text-[11px] font-bold">
              {businessTypeLabel}
            </span>
          </div>

          <h3 className="font-display text-lg sm:text-xl font-bold text-[#231812] flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#F37021] shrink-0" />
            <span className="truncate">{rfq.companyName}</span>
          </h3>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#7A6356]">
            <span>
              {rfq.contactName} • {rfq.phone} • {rfq.email}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {formatDateTime(rfq.createdAt, locale)}
            </span>
          </div>
        </div>

        {canCancel && rfq.status === 'NEW' && onRequestCancel ? (
          <button
            type="button"
            onClick={() => onRequestCancel(rfq)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold transition-colors cursor-pointer shrink-0"
          >
            <Ban className="w-3.5 h-3.5" />
            <span>{t.b2bRfq.cancelBtn}</span>
          </button>
        ) : null}
      </div>

      {/* Status Progress Stepper */}
      <RfqProgressBar status={rfq.status} />

      {/* Requested Specific Products (items from BE-2) */}
      {rfq.items && rfq.items.length > 0 ? (
        <div className="space-y-2">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#7A6356] flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 text-[#F37021]" />
            <span>
              {t.b2bQuote.rfqItemsHeading} ({rfq.items.length})
            </span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {rfq.items.map((item) => {
              const prodName = item.product
                ? locale === 'en' && item.product.nameEn
                  ? item.product.nameEn
                  : item.product.name
                : item.productId;
              return (
                <div
                  key={item.id}
                  className="px-3 py-2 rounded-xl bg-[#FDFBF7] border border-[#EFE4D8] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#231812] truncate">{prodName}</p>
                    {item.product?.sku ? (
                      <p className="font-mono text-[10px] text-stone-500">{item.product.sku}</p>
                    ) : null}
                  </div>
                  {item.quantity ? (
                    <span className="px-2 py-0.5 rounded-full bg-orange-50 text-[#B45309] border border-orange-200 font-bold tabular-nums shrink-0">
                      × {item.quantity}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Product Interests + Expected Volume */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-8 space-y-2">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#7A6356] flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 text-[#F37021]" />
            <span>{t.b2bRfq.productInterestsLabel}</span>
          </p>
          {rfq.productInterests && rfq.productInterests.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {rfq.productInterests.map((item) => (
                <span
                  key={item}
                  className="px-3 py-1 rounded-full bg-[#FAF5EE] border border-[#EFE4D8] text-xs font-bold text-[#4A3B32]"
                >
                  {item}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-stone-400">{t.b2bRfq.notProvided}</p>
          )}
        </div>

        <div className="md:col-span-4 space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#7A6356]">
            {t.b2bRfq.expectedVolumeLabel}
          </p>
          <p className="text-sm font-bold text-[#231812]">
            {rfq.expectedVolume || t.b2bRfq.notProvided}
          </p>
        </div>
      </div>

      {/* Client notes if present */}
      {rfq.notes && rfq.notes.trim() ? (
        <div className="rounded-2xl bg-[#FDFBF7] border border-[#EFE4D8] p-3.5 text-xs text-[#5C493E] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
          <span className="font-bold text-[#231812] mr-1.5">{t.b2bRfq.notesLabel}:</span>
          <span>{rfq.notes}</span>
        </div>
      ) : null}

      {/* Admin Reply / Quote Block (adminNote) */}
      <div className="border-t border-stone-200 pt-4 space-y-1.5">
        <p
          className={`text-xs font-bold ${
            hasAdminNote ? 'text-[#B45309]' : 'text-stone-500'
          }`}
        >
          {t.b2bRfq.adminNoteBoxTitle}
        </p>

        <p
          className={`text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${
            hasAdminNote ? 'font-medium text-[#231812]' : 'text-stone-500 italic'
          }`}
        >
          {hasAdminNote ? rfq.adminNote : t.b2bRfq.adminNoteEmpty}
        </p>
      </div>
    </article>
  );
}

function B2bRequestsViewInner() {
  const { t } = useTranslation();
  const mounted = useMounted();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { isAuthenticated, isHydrated } = useAuthStore();

  const initialCode = searchParams.get('code')?.trim() || '';
  const initialEmail = searchParams.get('email')?.trim() || '';

  const [trackCode, setTrackCode] = useState(() => initialCode);
  const [trackEmail, setTrackEmail] = useState(() => initialEmail);
  const [activeTrackQuery, setActiveTrackQuery] = useState<{
    code: string;
    email: string;
  } | null>(() =>
    initialCode && initialEmail ? { code: initialCode, email: initialEmail } : null
  );
  const [rfqToCancel, setRfqToCancel] = useState<B2bRfq | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | B2bRfqStatus>('ALL');

  const authReady = Boolean(mounted && isHydrated);

  const {
    data: myRfqs = [],
    isLoading: isLoadingMyRfqs,
  } = useQuery<B2bRfq[]>({
    queryKey: ['my-b2b-rfqs'],
    queryFn: () => b2bRfqApi.getMyRfqs(),
    enabled: Boolean(authReady && isAuthenticated),
  });

  useRealtimeEvent(REALTIME_EVENTS.B2B_UPDATED, () => {
    queryClient.invalidateQueries({ queryKey: ['my-b2b-rfqs'] });
    queryClient.invalidateQueries({ queryKey: ['track-b2b-rfq'] });
    toast.info(t.realtime.b2bUpdatedToast);
  });

  const sortedMyRfqs = useMemo(() => {
    return [...myRfqs].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [myRfqs]);

  const filteredMyRfqs = useMemo(() => {
    if (statusFilter === 'ALL') return sortedMyRfqs;
    return sortedMyRfqs.filter((r) => r.status === statusFilter);
  }, [sortedMyRfqs, statusFilter]);

  const myRfqStatusCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: sortedMyRfqs.length };
    for (const r of sortedMyRfqs) {
      counts[r.status] = (counts[r.status] || 0) + 1;
    }
    return counts;
  }, [sortedMyRfqs]);

  const {
    data: trackedRfq,
    isFetching: isTracking,
    isError: isTrackError,
    error: trackError,
  } = useQuery<B2bRfq>({
    queryKey: ['track-b2b-rfq', activeTrackQuery?.code, activeTrackQuery?.email],
    queryFn: () =>
      b2bRfqApi.trackRfq(
        activeTrackQuery?.code || '',
        activeTrackQuery?.email || ''
      ),
    enabled: Boolean(activeTrackQuery?.code && activeTrackQuery?.email),
    retry: false,
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => b2bRfqApi.cancelRfq(id),
    onSuccess: () => {
      toast.success(t.b2bRfq.cancelSuccessToast);
      setRfqToCancel(null);
      queryClient.invalidateQueries({ queryKey: ['my-b2b-rfqs'] });
      queryClient.invalidateQueries({ queryKey: ['track-b2b-rfq'] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, t.b2bRfq.cancelErrorToast));
    },
  });

  useTrackGlobalLoading(cancelMutation.isPending);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = trackCode.trim();
    const email = trackEmail.trim();
    if (!code || !email || !email.includes('@')) {
      toast.error(t.b2bRfq.trackValidationError);
      return;
    }
    setActiveTrackQuery({ code, email });
  };

  const handleClearTrack = () => {
    setTrackCode('');
    setTrackEmail('');
    setActiveTrackQuery(null);
  };

  return (
    <div className="bg-[#FAF7F2] min-h-screen">
      <B2bSubNav />

      {/* Header */}
      <section className="bg-[#231812] text-white py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-bold text-[#F37021]">
            <ClipboardList className="w-3.5 h-3.5" />
            <span>{t.b2bRfq.requestsBadge}</span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <h1 className="font-display text-3xl sm:text-4xl font-bold">
                {t.b2bRfq.requestsTitle}
              </h1>
              <p className="text-sm sm:text-base text-stone-300 leading-relaxed">
                {t.b2bRfq.requestsSubtitle}
              </p>
            </div>

            <Link
              href="/b2b#rfq-form"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#F37021] hover:bg-[#D95D14] text-white text-xs sm:text-sm font-bold transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>{t.b2bRfq.myRfqsCreateBtn}</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="py-10 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          {/* Quick Lookup Card (Available both logged-in & guest) */}
          <div className="rounded-3xl bg-white border border-[#EFE4D8] p-6 sm:p-8 shadow-2xs space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#231812] flex items-center gap-2">
                <Search className="w-5 h-5 text-[#F37021]" />
                <span>{t.b2bRfq.trackCardTitle}</span>
              </h2>
              <p className="text-xs sm:text-sm text-[#5C493E]">
                {t.b2bRfq.trackCardDesc}
              </p>
            </div>

            <form
              onSubmit={handleTrackSubmit}
              className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
            >
              <div className="md:col-span-4 space-y-1.5">
                <label
                  htmlFor="track-rfq-code"
                  className="block text-xs font-extrabold uppercase tracking-wider text-[#4A3B32]"
                >
                  {t.b2bRfq.trackCodeLabel}
                </label>
                <input
                  id="track-rfq-code"
                  type="text"
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value)}
                  placeholder={t.b2bRfq.trackCodePlaceholder}
                  className="w-full h-11 px-4 rounded-xl border border-[#E5D5C5] bg-[#FDFBF7] text-sm font-mono font-semibold text-[#231812] placeholder:text-[#A38E80] focus:outline-none focus:ring-2 focus:ring-[#F37021]/25 focus:border-[#F37021] focus:bg-white"
                />
              </div>

              <div className="md:col-span-5 space-y-1.5">
                <label
                  htmlFor="track-rfq-email"
                  className="block text-xs font-extrabold uppercase tracking-wider text-[#4A3B32]"
                >
                  {t.b2bRfq.trackEmailLabel}
                </label>
                <input
                  id="track-rfq-email"
                  type="email"
                  value={trackEmail}
                  onChange={(e) => setTrackEmail(e.target.value)}
                  placeholder={t.b2bRfq.trackEmailPlaceholder}
                  className="w-full h-11 px-4 rounded-xl border border-[#E5D5C5] bg-[#FDFBF7] text-sm font-medium text-[#231812] placeholder:text-[#A38E80] focus:outline-none focus:ring-2 focus:ring-[#F37021]/25 focus:border-[#F37021] focus:bg-white"
                />
              </div>

              <div className="md:col-span-3 flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isTracking}
                  className="flex-1 h-11 px-5 rounded-xl bg-[#231812] hover:bg-[#F37021] disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isTracking ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t.b2bRfq.trackingBtn}</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4" />
                      <span>{t.b2bRfq.trackSubmitBtn}</span>
                    </>
                  )}
                </button>

                {activeTrackQuery ? (
                  <button
                    type="button"
                    onClick={handleClearTrack}
                    className="h-11 px-3.5 rounded-xl border border-[#E5D5C5] text-xs font-bold text-[#5C493E] hover:border-[#F37021] hover:text-[#F37021] transition-colors cursor-pointer"
                  >
                    {t.b2bRfq.trackResetBtn}
                  </button>
                ) : null}
              </div>
            </form>

            {isTrackError ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-700">
                {getApiErrorMessage(trackError, t.b2bRfq.trackNotFoundError)}
              </div>
            ) : null}

            {trackedRfq ? (
              <div className="pt-2 space-y-3">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#F37021]">
                  {t.b2bRfq.trackResultTitle}
                </p>
                <B2bRfqCard
                  rfq={trackedRfq}
                  canCancel={Boolean(authReady && isAuthenticated && trackedRfq.status === 'NEW')}
                  onRequestCancel={setRfqToCancel}
                />
              </div>
            ) : null}
          </div>

          {/* Authenticated User's RFQ List */}
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#231812] flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-[#F37021]" />
                  <span>{t.b2bRfq.myRfqsTitle}</span>
                </h2>
                <p className="text-xs sm:text-sm text-[#5C493E] mt-1">
                  {t.b2bRfq.myRfqsSubtitle}
                </p>
              </div>
            </div>

            {!authReady ? (
              <div className="rounded-3xl bg-white border border-[#EFE4D8] p-10 flex justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#F37021]" />
              </div>
            ) : !isAuthenticated ? (
              <div className="rounded-3xl bg-white border border-[#EFE4D8] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="font-display text-lg font-bold text-[#231812]">
                    {t.b2bRfq.myRfqsLoginHintTitle}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5C493E]">
                    {t.b2bRfq.myRfqsLoginHintDesc}
                  </p>
                </div>
                <Link
                  href="/login?redirect=/b2b/requests"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#231812] hover:bg-[#F37021] text-white text-xs sm:text-sm font-bold transition-colors shrink-0"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{t.b2bRfq.myRfqsLoginBtn}</span>
                </Link>
              </div>
            ) : isLoadingMyRfqs ? (
              <div className="space-y-4">
                {[1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="h-56 rounded-2xl bg-white border border-stone-200 p-6 animate-pulse space-y-4"
                  >
                    <div className="h-5 w-48 bg-stone-200 rounded" />
                    <div className="h-14 w-full bg-stone-100 rounded-xl" />
                    <div className="h-10 w-2/3 bg-stone-100 rounded" />
                  </div>
                ))}
              </div>
            ) : sortedMyRfqs.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="w-6 h-6" />}
                title={t.b2bRfq.myRfqsEmptyTitle}
                description={t.b2bRfq.myRfqsEmptyDesc}
                action={
                  <Link
                    href="/b2b#rfq-form"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F37021] hover:bg-[#D95D14] text-white text-xs font-bold transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{t.b2bRfq.myRfqsCreateBtn}</span>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-5">
                <FilterPills<'ALL' | B2bRfqStatus>
                  value={statusFilter}
                  onChange={setStatusFilter}
                  items={[
                    { id: 'ALL', label: t.b2bRfq.filterAll, count: myRfqStatusCounts.ALL || 0 },
                    ...B2B_RFQ_STATUSES.map((st) => ({
                      id: st,
                      label: t.b2bRfq.statuses[st],
                      count: myRfqStatusCounts[st] || 0,
                    })),
                  ]}
                />
                {filteredMyRfqs.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardList className="w-6 h-6" />}
                    title={t.b2bRfq.emptyTitle}
                    description={t.b2bRfq.emptyDesc}
                  />
                ) : (
                  filteredMyRfqs.map((rfq) => (
                    <B2bRfqCard
                      key={rfq.id}
                      rfq={rfq}
                      canCancel={rfq.status === 'NEW'}
                      onRequestCancel={setRfqToCancel}
                    />
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <PortalAlertDialog
        open={Boolean(rfqToCancel)}
        title={t.b2bRfq.cancelDialogTitle}
        subtitle={rfqToCancel ? `${rfqToCancel.rfqCode || rfqToCancel.id} • ${rfqToCancel.companyName}` : undefined}
        description={t.b2bRfq.cancelDialogDesc}
        confirmLabel={
          cancelMutation.isPending ? t.b2bRfq.cancellingBtn : t.b2bRfq.cancelBtn
        }
        isPending={cancelMutation.isPending}
        variant="danger"
        onConfirm={() => {
          if (rfqToCancel) {
            cancelMutation.mutate(rfqToCancel.id);
          }
        }}
        onCancel={() => {
          if (!cancelMutation.isPending) {
            setRfqToCancel(null);
          }
        }}
      />
    </div>
  );
}

export function B2bRequestsView() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#F37021]" />
        </div>
      }
    >
      <B2bRequestsViewInner />
    </Suspense>
  );
}

export default B2bRequestsView;
