'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { paymentsApi } from '@/services';
import { PortalDialog } from '@/components/common';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTranslation } from '@/i18n';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';
import { getApiErrorMessage } from '@/utils/error';
import { maskBankAccountNumber, normalizeAccountHolderName } from '@/utils/vietQr';
import type { AdminBranchPaymentConfigRow, SupportedBank } from '@/types';

export interface BranchPaymentConfigModalProps {
  branchId: string | null;
  branchName?: string;
  initialRow?: AdminBranchPaymentConfigRow | null;
  onClose: () => void;
}

function BranchPaymentConfigFormInner({
  branchId,
  branchName,
  detailRow,
  banks,
  onClose,
}: {
  branchId: string;
  branchName: string;
  detailRow: AdminBranchPaymentConfigRow | null;
  banks: SupportedBank[];
  onClose: () => void;
}) {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();

  const cfg = detailRow?.config;
  const existingRawAccount = cfg?.accountNumber || '';
  const existingIsMasked =
    existingRawAccount.includes('*') || existingRawAccount.includes('•');

  const [bankCode, setBankCode] = useState(cfg?.bankCode || banks[0]?.bankCode || '');
  const [bankBin, setBankBin] = useState(
    cfg?.bankBin ||
      banks.find((b) => b.bankCode === (cfg?.bankCode || banks[0]?.bankCode))?.bankBin ||
      ''
  );
  const [bankName, setBankName] = useState(
    cfg?.bankName ||
      banks.find((b) => b.bankCode === (cfg?.bankCode || banks[0]?.bankCode))?.bankName ||
      ''
  );
  const [accountNumber, setAccountNumber] = useState(
    existingIsMasked ? '' : existingRawAccount
  );
  const [accountName, setAccountName] = useState(cfg?.accountName || '');
  const [paymentNote, setPaymentNote] = useState(cfg?.paymentNote || '');
  const [isEnabled, setIsEnabled] = useState(cfg ? cfg.isEnabled : true);

  const upsertMutation = useMutation({
    mutationFn: () =>
      paymentsApi.upsertBranchConfig(branchId, {
        bankCode: bankCode.trim(),
        bankBin: bankBin.trim() || undefined,
        bankName: bankName.trim() || undefined,
        accountNumber: accountNumber.replace(/\s+/g, '').trim(),
        accountName: normalizeAccountHolderName(accountName),
        isEnabled,
        paymentNote: paymentNote.trim() || null,
      }),
    onSuccess: () => {
      toast.success(t.vietQr.configSavedToast);
      queryClient.invalidateQueries({ queryKey: ['admin-branch-payment-configs'] });
      queryClient.invalidateQueries({ queryKey: ['admin-branch-payment-config', branchId] });
      queryClient.invalidateQueries({ queryKey: ['branch-qr-availability'] });
      onClose();
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en'
            ? 'Failed to save branch payment configuration.'
            : 'Không thể lưu cấu hình thanh toán chi nhánh.'
        )
      );
    },
  });

  useTrackGlobalLoading(upsertMutation.isPending);

  const handleBankChange = (nextCode: string) => {
    setBankCode(nextCode);
    const matched = banks.find((b) => b.bankCode === nextCode);
    if (matched) {
      setBankBin(matched.bankBin);
      setBankName(matched.bankName);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedAcct = accountNumber.replace(/\s+/g, '').trim();
    const cleanedHolder = normalizeAccountHolderName(accountName);
    if (!bankCode || !cleanedAcct || !cleanedHolder) {
      toast.error(
        locale === 'en'
          ? 'Please enter bank, valid account number, and account holder name.'
          : 'Vui lòng nhập đầy đủ ngân hàng, số tài khoản và tên chủ tài khoản.'
      );
      return;
    }
    upsertMutation.mutate();
  };

  return (
    <PortalDialog
      open
      onOpenChange={(open) => {
        if (!open && !upsertMutation.isPending) onClose();
      }}
      title={`${t.vietQr.configModalTitle} — ${branchName}`}
      description={t.vietQr.configModalDesc}
      maxWidth="lg"
      formId="branch-payment-config-form"
      submitLabel={t.vietQr.saveConfigBtn}
      isPending={upsertMutation.isPending}
    >
      <form
        id="branch-payment-config-form"
        onSubmit={handleSubmit}
        className="space-y-4 text-xs sm:text-sm"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              {t.vietQr.fieldBankLabel}
            </label>
            <Select value={bankCode} onValueChange={handleBankChange}>
              <SelectTrigger aria-label={t.vietQr.fieldBankLabel} className="border-stone-200">
                <SelectValue placeholder={t.vietQr.fieldBankPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {banks.map((b) => (
                  <SelectItem key={b.bankCode} value={b.bankCode}>
                    {b.bankCode} — {b.bankName} (BIN {b.bankBin})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              {t.vietQr.fieldBankBinLabel}
            </label>
            <input
              type="text"
              required
              pattern="\d{6}"
              maxLength={6}
              value={bankBin}
              onChange={(e) => setBankBin(e.target.value.replace(/\D/g, ''))}
              placeholder="970436"
              className="h-10 w-full px-3 rounded-xl border border-stone-200 font-mono text-xs text-[#231812] focus:outline-none focus:border-[#F37021] focus:ring-2 focus:ring-[#F37021]/20"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              {t.vietQr.fieldAccountNumberLabel}
            </label>
            <input
              type="text"
              required
              autoComplete="off"
              maxLength={30}
              value={accountNumber}
              onChange={(e) =>
                setAccountNumber(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))
              }
              placeholder={
                existingIsMasked
                  ? `${locale === 'en' ? 'Current:' : 'Hiện tại:'} ${maskBankAccountNumber(
                      existingRawAccount
                    )}`
                  : '0123456789'
              }
              className="h-10 w-full px-3 rounded-xl border border-stone-200 font-mono text-xs text-[#231812] focus:outline-none focus:border-[#F37021] focus:ring-2 focus:ring-[#F37021]/20"
            />
            {cfg && (
              <p className="mt-1 text-[11px] text-stone-500 font-mono">
                {locale === 'en' ? 'Saved:' : 'Đang lưu:'}{' '}
                {maskBankAccountNumber(cfg.maskedAccountNumber || cfg.accountNumber)}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              {t.vietQr.fieldAccountHolderLabel}
            </label>
            <input
              type="text"
              required
              maxLength={70}
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              onBlur={() => setAccountName(normalizeAccountHolderName(accountName))}
              placeholder={t.vietQr.fieldAccountHolderPlaceholder}
              className="h-10 w-full px-3 rounded-xl border border-stone-200 font-mono uppercase text-xs text-[#231812] focus:outline-none focus:border-[#F37021] focus:ring-2 focus:ring-[#F37021]/20"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1.5">
            {t.vietQr.fieldPaymentNoteLabel}
          </label>
          <input
            type="text"
            maxLength={300}
            value={paymentNote}
            onChange={(e) => setPaymentNote(e.target.value)}
            placeholder={t.vietQr.fieldPaymentNotePlaceholder}
            className="h-10 w-full px-3 rounded-xl border border-stone-200 text-xs text-[#231812] focus:outline-none focus:border-[#F37021] focus:ring-2 focus:ring-[#F37021]/20"
          />
        </div>

        <Separator />

        <label className="flex items-center gap-2.5 cursor-pointer py-1">
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={(e) => setIsEnabled(e.target.checked)}
            className="w-4 h-4 rounded border-stone-300 accent-[#F37021]"
          />
          <span className="text-xs font-semibold text-[#231812]">
            {t.vietQr.fieldEnabledLabel}
          </span>
        </label>
      </form>
    </PortalDialog>
  );
}

export function BranchPaymentConfigModal({
  branchId,
  branchName,
  initialRow,
  onClose,
}: BranchPaymentConfigModalProps) {
  const { t } = useTranslation();

  const { data: banks = [], isLoading: loadingBanks } = useQuery({
    queryKey: ['supported-napas-banks'],
    queryFn: () => paymentsApi.getSupportedBanks(),
    enabled: Boolean(branchId),
    staleTime: 300_000,
  });

  const { data: fetchedDetail, isLoading: loadingDetail } = useQuery({
    queryKey: ['admin-branch-payment-config', branchId],
    queryFn: () => paymentsApi.getAdminBranchConfig(branchId!),
    enabled: Boolean(branchId),
  });

  if (!branchId) return null;

  const resolvedRow = fetchedDetail ?? initialRow ?? null;
  const resolvedName = branchName || resolvedRow?.branchName || 'Cobi Bread';

  if (loadingBanks || loadingDetail) {
    return (
      <PortalDialog
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        title={`${t.vietQr.configModalTitle} — ${resolvedName}`}
        maxWidth="lg"
      >
        <div className="py-12 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#F37021]" />
        </div>
      </PortalDialog>
    );
  }

  return (
    <BranchPaymentConfigFormInner
      key={`${branchId}-${resolvedRow?.config?.updatedAt || 'init'}`}
      branchId={branchId}
      branchName={resolvedName}
      detailRow={resolvedRow}
      banks={banks}
      onClose={onClose}
    />
  );
}

export default BranchPaymentConfigModal;
