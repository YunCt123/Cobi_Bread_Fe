'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { ordersApi } from '@/services/orderService';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { formatCurrencyVND, formatDateTime } from '@/utils/format';
import { getApiErrorMessage } from '@/utils/error';
import { useTranslation } from '@/i18n';
import type { Order, OrderPaymentInfo } from '@/types';

interface BankTransferVnpayPanelProps {
  order: Order;
}

export function BankTransferVnpayPanel({ order }: BankTransferVnpayPanelProps) {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const [copiedMemo, setCopiedMemo] = useState(false);
  const [gatewayUnavailable, setGatewayUnavailable] = useState(false);

  const {
    data: paymentInfo,
    isFetching,
    refetch,
  } = useQuery<OrderPaymentInfo>({
    queryKey: ['order-payment-info', order.id],
    queryFn: () => ordersApi.getPaymentInfo(order.id),
    initialData: {
      orderId: order.id,
      orderCode: order.orderCode,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      orderStatus: order.status,
      totalAmount: order.totalAmount,
      paidAt: order.paidAt ?? null,
      paymentReference: order.paymentReference ?? null,
    },
    refetchInterval: (query) =>
      query.state.data?.paymentStatus === 'PAID' ? false : 5000,
  });

  useRealtimeEvent(REALTIME_EVENTS.ORDER_UPDATED, (payload) => {
    const rec = payload as Record<string, unknown> | undefined;
    const payloadOrderId = typeof rec?.orderId === 'string' ? rec.orderId : typeof rec?.id === 'string' ? rec.id : null;
    if (!payloadOrderId || payloadOrderId === order.id) {
      queryClient.invalidateQueries({ queryKey: ['order-payment-info', order.id] });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    }
  });

  const payVnpayMutation = useMutation({
    mutationFn: () => ordersApi.createVnpayPayment(order.id),
    onSuccess: (res) => {
      setGatewayUnavailable(false);
      if (res.paymentUrl && typeof window !== 'undefined') {
        window.location.href = res.paymentUrl;
      }
    },
    onError: (err: unknown) => {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 503) {
        setGatewayUnavailable(true);
        toast.info(t.vnpay.gatewayNotConfiguredHint);
        return;
      }
      toast.error(getApiErrorMessage(err, t.vnpay.gatewayNotConfiguredHint));
    },
  });

  const isPaid =
    paymentInfo?.paymentStatus === 'PAID' || paymentInfo?.orderStatus === 'PAID';
  const transferMemo = `COBI ${order.orderCode}`;

  const handleCopyMemo = async () => {
    try {
      await navigator.clipboard.writeText(transferMemo);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedMemo(true);
    toast.success(t.checkoutFlow.bankCopiedToast);
    setTimeout(() => setCopiedMemo(false), 2000);
  };

  if (isPaid) {
    return (
      <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/80 p-4 sm:p-5 text-left space-y-2.5 text-xs">
        <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{t.vnpay.paymentStatusPaid}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-emerald-950">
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

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5 text-left space-y-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-extrabold text-[#231812] flex items-center gap-1.5 text-sm">
          <Building2 className="w-4 h-4 text-[#F37021] shrink-0" />
          <span>{t.vnpay.paymentStatusWaiting}</span>
        </p>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-amber-900 text-[11px] font-bold hover:bg-amber-100/60 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${isFetching ? 'animate-spin' : ''}`} />
          <span>{t.vnpay.refreshStatusBtn}</span>
        </button>
      </div>

      {/* Primary VNPAY Sandbox Payment Trigger (BE-5 POST /orders/:id/pay/vnpay) */}
      <button
        type="button"
        disabled={payVnpayMutation.isPending}
        onClick={() => payVnpayMutation.mutate()}
        className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-[#005BAA] hover:bg-[#004682] disabled:opacity-60 text-white font-bold text-sm shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
      >
        {payVnpayMutation.isPending ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{t.vnpay.creatingPaymentUrl}</span>
          </>
        ) : (
          <>
            <CreditCard className="w-4 h-4" />
            <span>{t.vnpay.payNowBtn}</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80" />
          </>
        )}
      </button>

      {gatewayUnavailable && (
        <div className="rounded-xl bg-white border border-amber-300 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{t.vnpay.gatewayNotConfiguredHint}</span>
        </div>
      )}

      {/* Bank Reference Details & Copyable Order Memo */}
      <div className="space-y-1 text-stone-700 pt-1 border-t border-amber-200/70">
        <p>
          <span className="text-stone-500">{t.ordersPage.totalPaid}</span>{' '}
          <strong className="font-black text-[#F37021] tabular-nums">
            {formatCurrencyVND(paymentInfo?.totalAmount ?? order.totalAmount, locale)}
          </strong>
        </p>
        <p>
          <span className="text-stone-500">{t.checkoutFlow.bankNameLabel}</span>{' '}
          <strong>{t.checkoutFlow.bankNameValue}</strong>
        </p>
        <p>
          <span className="text-stone-500">{t.checkoutFlow.bankAccountLabel}</span>{' '}
          <strong className="font-mono text-[#231812]">{t.checkoutFlow.bankAccountValue}</strong>
        </p>
        <p>
          <span className="text-stone-500">{t.checkoutFlow.bankHolderLabel}</span>{' '}
          <strong>{t.checkoutFlow.bankHolderValue}</strong>
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-amber-200 px-3 py-2.5">
        <div className="min-w-0">
          <span className="text-[10px] font-bold uppercase text-stone-400 block">
            {t.checkoutFlow.bankMemoLabel}
          </span>
          <span className="font-mono font-black text-sm text-[#F37021] break-all">
            {transferMemo}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopyMemo}
          className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#231812] hover:bg-[#F37021] text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
        >
          {copiedMemo ? (
            <Check className="w-3.5 h-3.5 text-emerald-300" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          <span>{t.checkoutFlow.bankCopyMemoBtn}</span>
        </button>
      </div>

      <p className="text-[11px] text-amber-900 flex items-start gap-1.5 leading-relaxed">
        <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
        <span>{t.vnpay.autoSyncHint}</span>
      </p>
    </div>
  );
}

export default BankTransferVnpayPanel;
