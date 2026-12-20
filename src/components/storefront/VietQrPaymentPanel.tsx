'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Loader2,
  QrCode,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { ordersApi, paymentsApi } from '@/services';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { formatCurrencyVND, formatDateTime } from '@/utils/format';
import { normalizeVietQrInfo, shouldStopPaymentPolling } from '@/utils/vietQr';
import { useTranslation } from '@/i18n';
import type { Order, TrackedOrderPaymentInfo } from '@/types';

export interface VietQrPaymentPanelProps {
  order: Order;
}

export function VietQrPaymentPanel({ order }: VietQrPaymentPanelProps) {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [generatedQrMap, setGeneratedQrMap] = useState<Record<string, string>>({});

  const customerEmail = order.customerEmail || order.user?.email || '';

  const {
    data: paymentInfo,
    isFetching,
    refetch,
  } = useQuery<TrackedOrderPaymentInfo>({
    queryKey: ['vietqr-payment-status', order.id, order.orderCode],
    queryFn: async () => {
      try {
        const info = await ordersApi.getPaymentInfo(order.id, true);
        if (info.vietQr || !customerEmail) {
          return info;
        }
      } catch {
        // Fallback to public track endpoint when guest or token missing
      }
      if (customerEmail) {
        return paymentsApi.trackOrderPayment({
          orderCode: order.orderCode,
          email: customerEmail,
          includeQr: true,
        });
      }
      return ordersApi.getPaymentInfo(order.id, true);
    },
    initialData: {
      orderId: order.id,
      orderCode: order.orderCode,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      orderStatus: order.status,
      totalAmount: order.totalAmount,
      paidAt: order.paidAt ?? null,
      paymentExpiresAt: order.paymentExpiresAt ?? null,
      isExpired: order.isExpired ?? false,
      paymentReference: order.paymentReference ?? null,
      vietQr: order.vietQr ?? null,
    },
    refetchInterval: (query) =>
      shouldStopPaymentPolling(query.state.data) ? false : 5000,
  });

  useRealtimeEvent(REALTIME_EVENTS.ORDER_UPDATED, (payload) => {
    const rec = payload as Record<string, unknown> | undefined;
    const payloadOrderId =
      typeof rec?.orderId === 'string'
        ? rec.orderId
        : typeof rec?.id === 'string'
        ? rec.id
        : null;
    if (!payloadOrderId || payloadOrderId === order.id) {
      queryClient.invalidateQueries({
        queryKey: ['vietqr-payment-status', order.id, order.orderCode],
      });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    }
  });

  const qrInfo = useMemo(
    () =>
      normalizeVietQrInfo(paymentInfo?.vietQr ?? order.vietQr, {
        orderCode: paymentInfo?.orderCode || order.orderCode,
        totalAmount: paymentInfo?.totalAmount ?? order.totalAmount,
        paymentExpiresAt:
          paymentInfo?.paymentExpiresAt ?? order.paymentExpiresAt ?? null,
      }),
    [paymentInfo, order]
  );

  const emvPayload = qrInfo?.emvPayload || null;

  useEffect(() => {
    if (!emvPayload || generatedQrMap[emvPayload]) return;
    let cancelled = false;
    QRCode.toDataURL(emvPayload, {
      width: 560,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#231812',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setGeneratedQrMap((prev) => ({ ...prev, [emvPayload]: url }));
        }
      })
      .catch(() => {
        // Ignore encoding failure; fallback manual transfer fields remain visible
      });
    return () => {
      cancelled = true;
    };
  }, [emvPayload, generatedQrMap]);

  const resolvedQrDataUrl =
    qrInfo?.qrDataUrl || (emvPayload ? generatedQrMap[emvPayload] || null : null);

  const isPaid =
    paymentInfo?.paymentStatus === 'PAID' || paymentInfo?.orderStatus === 'PAID';
  const isExpiredOrCancelled =
    !isPaid &&
    (paymentInfo?.isExpired === true || paymentInfo?.orderStatus === 'CANCELLED');

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // ignore clipboard errors
    }
    setCopiedField(key);
    toast.success(t.vietQr.copiedToast);
    window.setTimeout(() => {
      setCopiedField((curr) => (curr === key ? null : curr));
    }, 1800);
  };

  const handleIHavePaid = async () => {
    const res = await refetch();
    const paidNow =
      res.data?.paymentStatus === 'PAID' || res.data?.orderStatus === 'PAID';
    if (paidNow) {
      toast.success(t.vietQr.panelPaidTitle);
    } else {
      toast.info(t.vietQr.iHavePaidToast);
    }
  };

  if (isPaid) {
    return (
      <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/90 p-5 text-left space-y-3 text-xs">
        <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{t.vietQr.panelPaidTitle}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-emerald-950">
          <p>
            <span className="text-emerald-700">{t.vnpay.returnOrderCodeLabel}</span>{' '}
            <strong className="font-mono">{paymentInfo?.orderCode || order.orderCode}</strong>
          </p>
          <p>
            <span className="text-emerald-700">{t.vnpay.returnAmountLabel}</span>{' '}
            <strong className="tabular-nums">
              {formatCurrencyVND(paymentInfo?.totalAmount ?? order.totalAmount, locale)}
            </strong>
          </p>
          {paymentInfo?.paidAt && (
            <p>
              <span className="text-emerald-700">{t.vnpay.paidAtLabel}</span>{' '}
              <strong>{formatDateTime(paymentInfo.paidAt, locale)}</strong>
            </p>
          )}
          {paymentInfo?.paymentReference && (
            <p>
              <span className="text-emerald-700">{t.vnpay.transactionRefLabel}</span>{' '}
              <strong className="font-mono">{paymentInfo.paymentReference}</strong>
            </p>
          )}
        </div>
      </div>
    );
  }

  if (isExpiredOrCancelled) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-5 text-left space-y-2 text-xs text-rose-900">
        <div className="flex items-center gap-2 font-extrabold text-sm text-rose-800">
          <XCircle className="w-5 h-5 text-rose-600 shrink-0" aria-hidden="true" />
          <span>{t.vietQr.panelExpiredTitle}</span>
        </div>
        <p className="leading-relaxed">{t.vietQr.panelExpiredDesc}</p>
      </div>
    );
  }

  const transferAmount = qrInfo?.amount ?? paymentInfo?.totalAmount ?? order.totalAmount;
  const transferMemo = qrInfo?.transferContent || order.orderCode;

  return (
    <div className="rounded-3xl border-2 border-[#F37021]/30 bg-gradient-to-b from-orange-50/70 to-white p-4 sm:p-6 text-left space-y-4 text-xs shadow-sm">
      {/* Top Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-[#F37021] text-white flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <p className="font-extrabold text-[#231812] text-sm">{t.vietQr.panelTitle}</p>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-800">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              {t.vietQr.panelWaitingBadge}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-stone-200 text-stone-700 text-[11px] font-bold hover:border-[#F37021] hover:text-[#F37021] transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          <span>{t.vnpay.refreshStatusBtn}</span>
        </button>
      </div>

      <p className="text-xs text-stone-600 leading-relaxed">{t.vietQr.scanInstruction}</p>

      {/* Large Scannable QR Frame */}
      <div className="flex flex-col items-center justify-center rounded-2xl bg-white border border-stone-200 p-4 sm:p-5 shadow-2xs space-y-3">
        <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#231812]">
          <Building2 className="w-3.5 h-3.5 text-[#F37021]" aria-hidden="true" />
          <span>
            VIETQR • NAPAS 247
            {qrInfo?.bankCode ? ` • ${qrInfo.bankCode}` : ''}
          </span>
        </div>

        {qrInfo?.qrSvg ? (
          <div
            className="w-56 h-56 sm:w-64 sm:h-64 p-2 bg-white rounded-xl border border-stone-100 flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
            dangerouslySetInnerHTML={{ __html: qrInfo.qrSvg }}
          />
        ) : resolvedQrDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={resolvedQrDataUrl}
            alt={`VietQR ${order.orderCode}`}
            className="w-56 h-56 sm:w-64 sm:h-64 object-contain rounded-xl border border-stone-100 bg-white p-1"
          />
        ) : (
          <div className="w-56 h-56 sm:w-64 sm:h-64 rounded-xl bg-stone-50 border border-dashed border-stone-200 flex flex-col items-center justify-center gap-2 text-stone-400">
            <Loader2 className="w-6 h-6 animate-spin text-[#F37021]" />
            <span className="text-[11px] font-semibold">
              {locale === 'en' ? 'Generating VietQR...' : 'Đang tạo mã VietQR...'}
            </span>
          </div>
        )}

        {resolvedQrDataUrl && (
          <div className="w-full max-w-xs space-y-1 text-center">
            <a
              href={resolvedQrDataUrl}
              download={`VietQR-${order.orderCode}.png`}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#FAF7F2] hover:bg-orange-50 border border-stone-200 hover:border-[#F37021] text-[#231812] text-xs font-bold transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#F37021]" aria-hidden="true" />
              <span>{t.vietQr.downloadQrBtn}</span>
            </a>
            <p className="text-[10px] text-stone-500 leading-snug">
              {t.vietQr.downloadQrHint}
            </p>
          </div>
        )}
      </div>

      {/* Warning to keep exact Order Code memo */}
      <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-[11px] text-amber-950 font-semibold flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5">
          <p>{t.vietQr.exactMemoWarning}</p>
          {qrInfo?.paymentNote && (
            <p className="text-amber-800 font-normal">{qrInfo.paymentNote}</p>
          )}
        </div>
      </div>

      {/* Copyable Manual Fallback Fields */}
      <div className="rounded-2xl bg-white border border-stone-200 divide-y divide-stone-100 overflow-hidden">
        {(qrInfo?.bankName || qrInfo?.bankCode) && (
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase text-stone-400 block">
                {t.vietQr.bankLabel}
              </span>
              <strong className="text-xs sm:text-sm text-[#231812]">
                {qrInfo.bankName || qrInfo.bankCode}
                {qrInfo.bankName && qrInfo.bankCode ? ` (${qrInfo.bankCode})` : ''}
              </strong>
            </div>
          </div>
        )}

        {qrInfo?.accountName && (
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase text-stone-400 block">
                {t.vietQr.accountHolderLabel}
              </span>
              <strong className="text-xs sm:text-sm font-mono text-[#231812]">
                {qrInfo.accountName}
              </strong>
            </div>
          </div>
        )}

        {qrInfo?.accountNumber && (
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-stone-400 block">
                {t.vietQr.accountNumberLabel}
              </span>
              <strong className="text-sm font-mono font-black text-[#231812] break-all">
                {qrInfo.accountNumber}
              </strong>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('account', qrInfo.accountNumber!)}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-[#231812] hover:text-white text-[#231812] text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
            >
              {copiedField === 'account' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{t.vietQr.copyBtn}</span>
            </button>
          </div>
        )}

        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase text-stone-400 block">
              {t.vietQr.amountLabel}
            </span>
            <strong className="text-sm sm:text-base font-black text-[#F37021] tabular-nums">
              {formatCurrencyVND(transferAmount, locale)}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => handleCopy('amount', String(Math.round(transferAmount)))}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-[#231812] hover:text-white text-[#231812] text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
          >
            {copiedField === 'amount' ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{t.vietQr.copyBtn}</span>
          </button>
        </div>

        <div className="px-3.5 py-2.5 bg-orange-50/50 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase text-[#B45309] block">
              {t.vietQr.memoLabel}
            </span>
            <strong className="text-sm sm:text-base font-mono font-black text-[#231812] break-all">
              {transferMemo}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => handleCopy('memo', transferMemo)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#231812] hover:bg-[#F37021] text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
          >
            {copiedField === 'memo' ? (
              <Check className="w-3.5 h-3.5 text-emerald-300" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{t.vietQr.copyBtn}</span>
          </button>
        </div>
      </div>

      {/* Primary Action: Customer confirms they transferred -> immediate check */}
      <button
        type="button"
        onClick={handleIHavePaid}
        disabled={isFetching}
        className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-[#231812] hover:bg-[#F37021] disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        {isFetching ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
        )}
        <span>{t.vietQr.iHavePaidBtn}</span>
      </button>

      {/* Auto-polling & Expiration footer */}
      <div className="space-y-1 text-[11px] text-stone-500">
        {qrInfo?.expiresAt && (
          <p className="font-semibold text-amber-800">
            {t.vietQr.expiresAtPrefix}{' '}
            <strong>{formatDateTime(qrInfo.expiresAt, locale)}</strong>
          </p>
        )}
        <p className="flex items-start gap-1.5 leading-relaxed">
          <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{t.vietQr.autoPollingHint}</span>
        </p>
      </div>
    </div>
  );
}

export default VietQrPaymentPanel;
