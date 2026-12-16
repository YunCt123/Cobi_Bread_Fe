'use client';

import React, { Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Loader2,
  XCircle,
} from 'lucide-react';
import { ordersApi } from '@/services/orderService';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { formatCurrencyVND } from '@/utils/format';
import { useTranslation } from '@/i18n';
import type { VnpayVerifyReturnResponse } from '@/types';

function VnpayReturnContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { t, locale } = useTranslation();

  const paramsObj = useMemo(() => {
    const obj: Record<string, string> = {};
    searchParams.forEach((value, key) => {
      obj[key] = value;
    });
    return obj;
  }, [searchParams]);

  const queryKeyString = useMemo(() => searchParams.toString(), [searchParams]);

  const { data, isLoading, isError } = useQuery<VnpayVerifyReturnResponse>({
    queryKey: ['vnpay-verify-return', queryKeyString],
    queryFn: () => ordersApi.verifyVnpayReturn(paramsObj),
    enabled: Object.keys(paramsObj).length > 0,
    retry: 1,
  });

  useRealtimeEvent(REALTIME_EVENTS.ORDER_UPDATED, () => {
    queryClient.invalidateQueries({ queryKey: ['vnpay-verify-return'] });
    queryClient.invalidateQueries({ queryKey: ['my-orders'] });
  });

  const isSignatureValid =
    data?.isValidSignature !== false && data?.valid !== false && !isError;
  const isSuccess =
    isSignatureValid &&
    Boolean(
      data?.isSuccess ||
        data?.success ||
        data?.paymentStatus === 'PAID' ||
        data?.responseCode === '00'
    );

  const rawVnpAmount = paramsObj.vnp_Amount ? Number(paramsObj.vnp_Amount) / 100 : undefined;
  const displayAmount = data?.amount ?? rawVnpAmount;
  const displayOrderCode = data?.orderCode || paramsObj.vnp_TxnRef || '-';
  const displayTxnRef = data?.transactionNo || paramsObj.vnp_TransactionNo || '';

  return (
    <div className="min-h-[75vh] bg-[#FAF7F2] flex items-center justify-center px-4 py-12">
      <div className="bg-white rounded-3xl border border-stone-200 p-6 sm:p-10 max-w-lg w-full shadow-lg text-center space-y-5">
        {isLoading ? (
          <div className="py-10 flex flex-col items-center gap-3">
            <Loader2 className="w-10 h-10 text-[#F37021] animate-spin" />
            <p className="text-sm font-bold text-[#231812]">{t.vnpay.returnVerifying}</p>
          </div>
        ) : (
          <>
            <div
              className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto ${
                isSuccess
                  ? 'bg-emerald-50 text-emerald-600'
                  : !isSignatureValid
                  ? 'bg-red-50 text-red-600'
                  : 'bg-amber-50 text-amber-600'
              }`}
            >
              {isSuccess ? (
                <CheckCircle2 className="w-9 h-9" />
              ) : !isSignatureValid ? (
                <XCircle className="w-9 h-9" />
              ) : (
                <AlertTriangle className="w-9 h-9" />
              )}
            </div>

            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-bold text-[#231812]">
                {isSuccess
                  ? t.vnpay.returnTitleSuccess
                  : !isSignatureValid
                  ? t.vnpay.returnTitleInvalid
                  : t.vnpay.returnTitleFailed}
              </h1>
              {data?.message && (
                <p className="text-xs sm:text-sm text-stone-600">{data.message}</p>
              )}
            </div>

            <div className="rounded-2xl bg-[#FAF7F2] border border-stone-200 p-4 text-left space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-stone-500">{t.vnpay.returnOrderCodeLabel}</span>
                <strong className="font-mono text-[#231812]">{displayOrderCode}</strong>
              </div>
              {displayAmount !== undefined && Number.isFinite(displayAmount) && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-stone-500">{t.vnpay.returnAmountLabel}</span>
                  <strong className="text-[#F37021] font-black tabular-nums">
                    {formatCurrencyVND(displayAmount, locale)}
                  </strong>
                </div>
              )}
              {displayTxnRef && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-stone-500">{t.vnpay.returnTxnRefLabel}</span>
                  <strong className="font-mono text-[#231812]">{displayTxnRef}</strong>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Link
                href="/account/orders"
                className="flex-1 min-h-[44px] py-3 px-5 rounded-2xl bg-[#F37021] hover:bg-[#D95D14] text-white font-bold text-sm transition-colors inline-flex items-center justify-center gap-2"
              >
                <ClipboardList className="w-4 h-4" />
                <span>{t.vnpay.returnViewOrdersBtn}</span>
              </Link>
              <Link
                href="/"
                className="flex-1 min-h-[44px] py-3 px-5 rounded-2xl bg-[#231812] hover:bg-stone-800 text-white font-bold text-sm transition-colors inline-flex items-center justify-center gap-2"
              >
                <span>{t.vnpay.returnBackHomeBtn}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function VnpayReturnPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[75vh] bg-[#FAF7F2] flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-[#F37021] animate-spin" />
        </div>
      }
    >
      <VnpayReturnContent />
    </Suspense>
  );
}
