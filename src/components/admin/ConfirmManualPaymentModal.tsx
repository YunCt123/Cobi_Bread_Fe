'use client';

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { paymentsApi } from '@/services';
import { PortalModal } from '@/components/common';
import { useTranslation, getLocalizedBranchName } from '@/i18n';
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    confirmMutation.mutate();
  };

  return (
    <PortalModal
      open
      onOpenChange={(open) => {
        if (!open && !confirmMutation.isPending) onClose();
      }}
      title={t.vietQr.confirmModalTitle}
      description={t.vietQr.confirmModalDesc}
      icon={<CheckCircle2 className="w-4 h-4" />}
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
        <div className="rounded-2xl bg-[#FAF7F2] border border-stone-200/80 p-3.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-stone-500">
              {locale === 'en' ? 'Order Code:' : 'Mã đơn (Nội dung CK):'}
            </span>
            <strong className="font-mono text-sm font-black text-[#F37021]">
              {order.orderCode}
            </strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-stone-500">
              {locale === 'en' ? 'Expected Amount:' : 'Số tiền cần đối chiếu:'}
            </span>
            <strong className="text-sm font-black text-[#231812] tabular-nums">
              {formatCurrencyVND(order.totalAmount, locale)}
            </strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-stone-500">
              {locale === 'en' ? 'Customer:' : 'Khách hàng:'}
            </span>
            <strong className="text-[#231812]">
              {order.shippingAddress?.recipientName || order.user?.fullName || '—'}
            </strong>
          </div>
          {order.branch && (
            <div className="flex items-center justify-between">
              <span className="text-stone-500">
                {locale === 'en' ? 'Branch:' : 'Chi nhánh nhận:'}
              </span>
              <strong className="text-[#231812]">
                {getLocalizedBranchName(order.branch, locale)}
              </strong>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-[#231812] mb-1.5">
            {t.vietQr.confirmRefLabel}
          </label>
          <input
            type="text"
            maxLength={100}
            value={paymentReference}
            onChange={(e) => setPaymentReference(e.target.value)}
            placeholder={t.vietQr.confirmRefPlaceholder}
            className="w-full h-10 px-3.5 rounded-xl border border-stone-300 font-mono text-xs focus:outline-none focus:border-[#F37021]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#231812] mb-1.5">
            {t.vietQr.confirmNoteLabel}
          </label>
          <textarea
            rows={2}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.vietQr.confirmNotePlaceholder}
            className="w-full p-3 rounded-xl border border-stone-300 text-xs focus:outline-none focus:border-[#F37021]"
          />
        </div>
      </form>
    </PortalModal>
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
