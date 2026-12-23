'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { ordersApi } from '@/services';
import { PayosPaymentPanel } from '@/components/storefront/PayosPaymentPanel';
import { useTranslation } from '@/i18n';
import type { Order } from '@/types';

function CheckoutResultContent() {
  const { t, locale } = useTranslation();
  const searchParams = useSearchParams();
  const orderId = searchParams.get('orderId')?.trim() || '';
  const statusHint = searchParams.get('status')?.trim().toLowerCase() || '';

  const {
    data: order,
    isLoading,
    isError,
  } = useQuery<Order>({
    queryKey: ['checkout-result-order', orderId],
    queryFn: () => ordersApi.getById(orderId),
    enabled: Boolean(orderId),
    retry: 1,
  });

  if (!orderId) {
    return (
      <div className="bg-white rounded-3xl border border-stone-200 p-6 sm:p-8 max-w-lg w-full text-center space-y-4">
        <h1 className="text-lg font-semibold text-stone-900">
          {t.payos.resultPageTitle}
        </h1>
        <p className="text-xs text-stone-600">{t.payos.resultMissingOrder}</p>
        <Link
          href="/account/orders"
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-5 text-xs font-medium text-white"
        >
          {t.payos.viewOrderBtn}
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="bg-white rounded-3xl border border-stone-200 p-8 max-w-lg w-full flex flex-col items-center gap-3 text-xs text-stone-500">
        <Loader2 className="w-6 h-6 animate-spin text-orange-600" aria-hidden="true" />
        <span>
          {locale === 'en' ? 'Checking order status...' : 'Đang kiểm tra trạng thái đơn hàng...'}
        </span>
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="bg-white rounded-3xl border border-stone-200 p-6 sm:p-8 max-w-lg w-full text-center space-y-4">
        <h1 className="text-lg font-semibold text-stone-900">
          {t.payos.resultPageTitle}
        </h1>
        <p className="text-xs text-stone-600">
          {locale === 'en'
            ? 'Please sign in or visit My Orders to check your payment status.'
            : 'Vui lòng đăng nhập hoặc mở mục Đơn hàng của tôi để xem trạng thái thanh toán.'}
        </p>
        <Link
          href="/account/orders"
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-5 text-xs font-medium text-white"
        >
          {t.payos.viewOrderBtn}
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-stone-200 p-5 sm:p-8 max-w-lg w-full space-y-4 shadow-sm">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-base sm:text-lg font-semibold text-stone-900">
          {t.payos.resultPageTitle}
        </h1>
        <span className="font-mono text-xs text-stone-600">{order.orderCode}</span>
      </div>

      {statusHint === 'cancelled' && order.paymentStatus !== 'PAID' && (
        <p className="text-xs text-amber-800">
          {locale === 'en'
            ? 'You exited the payOS window. You can scan the QR below to continue paying.'
            : 'Bạn đã thoát khỏi trang payOS. Bạn vẫn có thể quét mã QR bên dưới để tiếp tục thanh toán.'}
        </p>
      )}

      <PayosPaymentPanel order={order} />

      <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-stone-600 hover:text-stone-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.common.backToHome}</span>
        </Link>
        <Link
          href="/account/orders"
          className="text-xs font-medium text-orange-700 hover:underline"
        >
          {t.payos.viewOrderBtn}
        </Link>
      </div>
    </div>
  );
}

export default function CheckoutResultPage() {
  return (
    <div className="min-h-[75vh] bg-[#FAF7F2] flex items-center justify-center p-4 py-10">
      <Suspense
        fallback={
          <div className="p-8 text-xs text-stone-500">
            <Loader2 className="w-5 h-5 animate-spin mx-auto" aria-hidden="true" />
          </div>
        }
      >
        <CheckoutResultContent />
      </Suspense>
    </div>
  );
}
