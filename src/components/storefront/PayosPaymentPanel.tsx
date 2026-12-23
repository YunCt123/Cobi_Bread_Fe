'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { ordersApi, paymentsApi } from '@/services';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeContext } from '@/providers/RealtimeProvider';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { formatCurrencyVND } from '@/utils/format';
import {
  derivePayosPanelState,
  formatPayosCountdown,
  isPayosNotConfiguredError,
  shouldStopPayosPolling,
} from '@/utils/payosPayment';
import { useTranslation } from '@/i18n';
import type {
  Order,
  PaymentStatusEventPayload,
  PayosPaymentLinkResponse,
  TrackedOrderPaymentInfo,
} from '@/types';

export interface PayosPaymentPanelProps {
  order: Pick<
    Order,
    | 'id'
    | 'orderCode'
    | 'paymentMethod'
    | 'paymentStatus'
    | 'status'
    | 'totalAmount'
    | 'paymentExpiresAt'
    | 'isExpired'
    | 'customerEmail'
    | 'user'
  >;
  onStateChange?: (state: 'WAITING' | 'PAID' | 'EXPIRED_OR_CANCELLED') => void;
}

export function PayosPaymentPanel({ order, onStateChange }: PayosPaymentPanelProps) {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const { socket, isConnected } = useRealtimeContext();

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [generatedQrUrl, setGeneratedQrUrl] = useState<string | null>(null);
  const [socketPaymentStatus, setSocketPaymentStatus] = useState<
    PaymentStatusEventPayload['status'] | null
  >(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const customerEmail = order.customerEmail || order.user?.email || '';

  // Subscribe guest/auth socket to `order:<orderId>` room and clean up on unmount
  useEffect(() => {
    if (!socket || !order.id) return;
    socket.emit(REALTIME_EVENTS.ORDER_SUBSCRIBE, { orderId: order.id });
    return () => {
      socket.emit(REALTIME_EVENTS.ORDER_UNSUBSCRIBE, { orderId: order.id });
    };
  }, [socket, isConnected, order.id]);

  // Listen to both `payment:status` and `order:updated`
  useRealtimeEvent<PaymentStatusEventPayload>(
    REALTIME_EVENTS.PAYMENT_STATUS,
    (payload) => {
      if (!payload || payload.orderId !== order.id) return;
      setSocketPaymentStatus(payload.status);
      queryClient.invalidateQueries({
        queryKey: ['payos-payment-status', order.id, order.orderCode],
      });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
    { debounceMs: 0 }
  );

  useRealtimeEvent<Record<string, unknown>>(
    REALTIME_EVENTS.ORDER_UPDATED,
    (payload) => {
      const payloadOrderId =
        typeof payload?.orderId === 'string'
          ? payload.orderId
          : typeof payload?.id === 'string'
          ? payload.id
          : null;
      if (!payloadOrderId || payloadOrderId === order.id) {
        queryClient.invalidateQueries({
          queryKey: ['payos-payment-status', order.id, order.orderCode],
        });
        queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      }
    },
    { debounceMs: 0 }
  );

  // Live payment status query with 5s polling fallback (automatically stops when terminal)
  const { data: paymentInfo } = useQuery<TrackedOrderPaymentInfo>({
    queryKey: ['payos-payment-status', order.id, order.orderCode],
    queryFn: async () => {
      try {
        return await ordersApi.getPaymentInfo(order.id, false);
      } catch {
        if (customerEmail) {
          return paymentsApi.trackOrderPayment({
            orderCode: order.orderCode,
            email: customerEmail,
          });
        }
        throw new Error('Unable to fetch payment status');
      }
    },
    initialData: {
      orderId: order.id,
      orderCode: order.orderCode,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      orderStatus: order.status,
      totalAmount: order.totalAmount,
      paymentExpiresAt: order.paymentExpiresAt ?? null,
      isExpired: order.isExpired ?? false,
    },
    refetchInterval: (query) => {
      const data = query.state.data;
      return shouldStopPayosPolling({
        paymentStatus: data?.paymentStatus,
        orderStatus: data?.orderStatus,
        isExpired: data?.isExpired,
        socketStatus: socketPaymentStatus,
      })
        ? false
        : 5000;
    },
  });

  const baseViewState = derivePayosPanelState({
    paymentStatus: paymentInfo?.paymentStatus,
    orderStatus: paymentInfo?.orderStatus,
    isExpired: paymentInfo?.isExpired,
    socketStatus: socketPaymentStatus,
  });

  // Create or reuse payOS link ONLY while waiting
  const {
    data: payosLink,
    isLoading: isCreatingLink,
    isError: isLinkError,
    error: linkError,
    refetch: retryCreateLink,
  } = useQuery<PayosPaymentLinkResponse>({
    queryKey: ['payos-link', order.id],
    queryFn: () => paymentsApi.createPayosPaymentLink(order.id),
    enabled: baseViewState === 'WAITING' && Boolean(order.id),
    staleTime: Infinity,
    retry: false,
  });

  const expiresAt = payosLink?.expiresAt ?? paymentInfo?.paymentExpiresAt ?? order.paymentExpiresAt ?? null;

  // Countdown tick only while waiting and expiresAt exists
  useEffect(() => {
    if (baseViewState !== 'WAITING' || !expiresAt) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [baseViewState, expiresAt]);

  const countdown = useMemo(
    () => formatPayosCountdown(expiresAt, nowMs),
    [expiresAt, nowMs]
  );

  const viewState =
    baseViewState === 'WAITING' && countdown?.expired
      ? 'EXPIRED_OR_CANCELLED'
      : baseViewState;

  useEffect(() => {
    onStateChange?.(viewState);
  }, [viewState, onStateChange]);

  // Render QR image from payOS `qrCode` EMVCo string
  const rawQrCode = payosLink?.qrCode ?? null;
  useEffect(() => {
    if (!rawQrCode) return;
    if (rawQrCode.startsWith('data:image/') || rawQrCode.startsWith('http')) {
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(rawQrCode, {
      width: 400,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#231812', light: '#FFFFFF' },
    })
      .then((dataUrl) => {
        if (!cancelled) setGeneratedQrUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setGeneratedQrUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [rawQrCode]);

  const resolvedQrSrc = rawQrCode
    ? rawQrCode.startsWith('data:image/') || rawQrCode.startsWith('http')
      ? rawQrCode
      : generatedQrUrl
    : null;

  const amount = payosLink?.amount ?? paymentInfo?.totalAmount ?? order.totalAmount;
  const transferMemo = payosLink?.description ?? order.orderCode;
  const accountNumber = payosLink?.accountNumber ?? null;
  const accountName = payosLink?.accountName ?? null;
  const notConfigured = isLinkError && isPayosNotConfiguredError(linkError);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(t.payos.copiedToast);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1500);
    } catch {
      toast.error(locale === 'en' ? 'Unable to copy' : 'Không thể sao chép');
    }
  };

  if (viewState === 'PAID') {
    return (
      <div className="py-4 text-center space-y-3 border-t border-stone-200/80">
        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800">
          {t.payos.panelPaidBadge}
        </span>
        <div className="flex items-center justify-center gap-2 text-emerald-700">
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold">{t.payos.paidTitle}</h3>
        </div>
        <p className="text-xs text-stone-600 max-w-sm mx-auto">{t.payos.paidDesc}</p>
        <p className="font-mono text-xs text-stone-700">
          {order.orderCode} · {formatCurrencyVND(amount, locale)}
        </p>
        <div className="pt-1">
          <Link
            href="/account/orders"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-5 text-xs font-medium text-white transition-colors"
          >
            {t.payos.viewOrderBtn}
          </Link>
        </div>
      </div>
    );
  }

  if (viewState === 'EXPIRED_OR_CANCELLED') {
    return (
      <div className="py-4 text-center space-y-3 border-t border-stone-200/80">
        <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-3 py-1 text-[11px] font-semibold text-red-700">
          {t.payos.panelExpiredBadge}
        </span>
        <div className="flex items-center justify-center gap-2 text-red-700">
          <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold">{t.payos.expiredTitle}</h3>
        </div>
        <p className="text-xs text-stone-600 max-w-sm mx-auto leading-relaxed">
          {t.payos.expiredDesc}{' '}
          <strong className="font-mono text-stone-900">{order.orderCode}</strong>
        </p>
        <div className="pt-1">
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-5 text-xs font-medium text-white transition-colors"
          >
            {t.payos.reorderBtn}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-3 text-left space-y-3 border-t border-stone-200/80">
      {/* Top status bar: text-only status pill + countdown */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center gap-2">
          <Loader2
            className="w-3.5 h-3.5 text-amber-600 animate-spin shrink-0"
            aria-hidden="true"
          />
          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
            {t.payos.panelWaitingBadge}
          </span>
        </div>
        {countdown && (
          <span className="text-xs font-mono font-medium text-stone-700 tabular-nums">
            {t.payos.countdownLabel}: {countdown.label}
          </span>
        )}
      </div>

      {/* Main layout: QR always visible without scrolling on both 390px mobile & desktop */}
      {isCreatingLink ? (
        <div className="py-6 flex flex-col items-center justify-center gap-2 text-xs text-stone-500">
          <Loader2 className="w-6 h-6 animate-spin text-orange-600" aria-hidden="true" />
          <span>{t.payos.generatingQr}</span>
        </div>
      ) : isLinkError ? (
        <div className="py-4 text-center space-y-2.5 text-xs">
          <p className="font-medium text-red-700">
            {notConfigured ? t.payos.notConfiguredNotice : t.payos.loadErrorTitle}
          </p>
          {!notConfigured && (
            <button
              type="button"
              onClick={() => retryCreateLink()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 text-xs font-medium text-stone-700 hover:border-orange-400 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.payos.retryBtn}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
          {resolvedQrSrc && (
            <div className="shrink-0 rounded-xl border border-stone-200 bg-white p-2">
              <img
                src={resolvedQrSrc}
                alt={t.payos.panelTitle}
                className="w-40 h-40 sm:w-44 sm:h-44 object-contain"
              />
            </div>
          )}

          <div className="w-full min-w-0 divide-y divide-stone-100 text-xs">
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-stone-500 shrink-0">{t.payos.amountLabel}</span>
              <div className="inline-flex items-center gap-1.5 min-w-0">
                <strong className="text-sm font-semibold text-orange-700 tabular-nums">
                  {formatCurrencyVND(amount, locale)}
                </strong>
                <button
                  type="button"
                  onClick={() => handleCopy('amount', String(amount))}
                  aria-label={t.payos.amountLabel}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
                >
                  {copiedKey === 'amount' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-stone-500 shrink-0">
                {t.payos.transferContentLabel}
              </span>
              <div className="inline-flex items-center gap-1.5 min-w-0">
                <strong className="font-mono text-stone-900 truncate">
                  {transferMemo}
                </strong>
                <button
                  type="button"
                  onClick={() => handleCopy('memo', transferMemo)}
                  aria-label={t.payos.transferContentLabel}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
                >
                  {copiedKey === 'memo' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {accountNumber && (
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-500 shrink-0">
                  {t.payos.bankAccountLabel}
                </span>
                <div className="inline-flex items-center gap-1.5 min-w-0">
                  <span className="font-mono text-stone-900 truncate">
                    {accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('account', accountNumber)}
                    aria-label={t.payos.bankAccountLabel}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
                  >
                    {copiedKey === 'account' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {accountName && (
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-500 shrink-0">
                  {t.payos.accountHolderLabel}
                </span>
                <span className="font-medium text-stone-900 text-right truncate">
                  {accountName}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Single-line memo warning + optional external payOS link */}
      <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-stone-600">
        <span>{t.payos.memoWarningOneLine}</span>
        {payosLink?.checkoutUrl && (
          <a
            href={payosLink.checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-orange-700 hover:underline shrink-0"
          >
            <span>{t.payos.openCheckoutUrlBtn}</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}

export default PayosPaymentPanel;
