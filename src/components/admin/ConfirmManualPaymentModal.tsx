'use client';

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { paymentsApi } from '@/services';
import { PortalDialog } from '@/components/common';
import { Separator } from '@/components/ui/separator';
import { useTranslation, getLocalizedBranchName } from '@/i18n';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';
import { formatCurrencyVND } from '@/utils/format';
import { getApiErrorMessage } from '@/utils/error';
import type { Order } from '@/types';

export interface ConfirmManualPaymentModalProps {
  order: Order | null;
  onClose: () => void;
  onConfirmed?: () => void;
}

function ConfirmManualPaymentForm({
  order,
  onClose,
  onConfirmed,
}: {
  order: Order;
  onClose: () => void;
  onConfirmed?: () => void;
}) {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const [paymentReference, setPaymentReference] = useState('');
  const [note, setNote] = useState('');

  const confirmMutation = useMutation({
    mutationFn: () =>
      paymentsApi.confirmManualPayment(order.id, {
        paymentReference: paymentReference.trim() || undefined,
        note: note.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success(t.vietQr.confirmSuccessToast);
      queryClient.invalidateQueries({ queryKey: ['pending-transfers'] });
      queryClient.invalidateQueries({ queryKey: ['portal-orders'] });
      queryClient.invalidateQueries({ queryKey: ['portal-shell-orders'] });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      queryClient.invalidateQueries({ queryKey: ['vietqr-payment-status'] });
      queryClient.invalidateQueries({ queryKey: ['order-payment-info'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview-analytics'] });
      queryClient.invalidateQueries({ queryKey: ['branch-overview-analytics'] });
      onConfirmed?.();
      onClose();
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en'
            ? 'Unable to confirm payment for this order.'
            : 'Không thể xác nhận thanh toán cho đơn hàng này.'
        )
      );
    },
  });

  useTrackGlobalLoading(confirmMutation.isPending);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    confirmMutation.mutate();
  };

  return (
    <PortalDialog
      open
      onOpenChange={(open) => {
        if (!open && !confirmMutation.isPending) onClose();
      }}
      title={t.vietQr.confirmModalTitle}
      description={t.vietQr.confirmModalDesc}
      maxWidth="md"
      formId="confirm-manual-payment-form"
      submitLabel={t.vietQr.confirmSubmitBtn}
      isPending={confirmMutation.isPending}
    >
      <form
        id="confirm-manual-payment-form"
        onSubmit={handleSubmit}
        className="space-y-4 text-xs sm:text-sm"
      >
        <dl className="space-y-2 text-xs">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-stone-500">
              {locale === 'en' ? 'Order Code' : 'Mã đơn (Nội dung CK)'}
            </dt>
            <dd className="font-mono text-sm font-bold text-[#231812]">
              {order.orderCode}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-stone-500">
              {locale === 'en' ? 'Expected Amount' : 'Số tiền cần đối chiếu'}
            </dt>
            <dd className="text-sm font-bold text-[#F37021] tabular-nums">
              {formatCurrencyVND(order.totalAmount, locale)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-stone-500">
              {locale === 'en' ? 'Customer' : 'Khách hàng'}
            </dt>
            <dd className="font-semibold text-[#231812] text-right">
              {order.shippingAddress?.recipientName || order.user?.fullName || '—'}
            </dd>
          </div>
          {order.branch && (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-stone-500">
                {locale === 'en' ? 'Branch' : 'Chi nhánh nhận'}
              </dt>
              <dd className="font-semibold text-[#231812] text-right">
                {getLocalizedBranchName(order.branch, locale)}
              </dd>
            </div>
          )}
        </dl>

        <Separator />

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              {t.vietQr.confirmRefLabel}
            </label>
            <input
              type="text"
              maxLength={100}
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              placeholder={t.vietQr.confirmRefPlaceholder}
              className="w-full h-10 px-3 rounded-xl border border-stone-200 bg-white font-mono text-xs text-[#231812] focus:outline-none focus:border-[#F37021] focus:ring-2 focus:ring-[#F37021]/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              {t.vietQr.confirmNoteLabel}
            </label>
            <textarea
              rows={2}
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.vietQr.confirmNotePlaceholder}
              className="w-full p-3 rounded-xl border border-stone-200 bg-white text-xs text-[#231812] focus:outline-none focus:border-[#F37021] focus:ring-2 focus:ring-[#F37021]/20"
            />
          </div>
        </div>
      </form>
    </PortalDialog>
  );
}

export function ConfirmManualPaymentModal({
  order,
  onClose,
  onConfirmed,
}: ConfirmManualPaymentModalProps) {
  if (!order) return null;
  return (
    <ConfirmManualPaymentForm
      key={order.id}
      order={order}
      onClose={onClose}
      onConfirmed={onConfirmed}
    />
  );
}

export default ConfirmManualPaymentModal;
