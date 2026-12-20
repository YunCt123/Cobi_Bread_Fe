import type { Role } from '@/types/auth';
import type { OrderStatus, PaymentStatus } from '@/types/order';
import type { VietQrDisplayInfo, VietQrRawPayload } from '@/types/payment';

/**
 * Masks sensitive bank account digits for list/card display.
 * Preserves server-side masked strings (containing * or •), otherwise masks all but last 4 chars.
 */
export function maskBankAccountNumber(raw?: string | null): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '—';
  if (cleaned.includes('*') || cleaned.includes('•')) {
    return cleaned;
  }
  if (cleaned.length <= 4) {
    const keep = Math.max(1, Math.floor(cleaned.length / 2));
    return `${'•'.repeat(cleaned.length - keep)}${cleaned.slice(-keep)}`;
  }
  return `${'•'.repeat(cleaned.length - 4)}${cleaned.slice(-4)}`;
}

/**
 * Normalizes Vietnamese diacritics and uppercases bank account holder name (NAPAS convention).
 */
export function normalizeAccountHolderName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9\s.&-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function normalizeVietQrInfo(
  raw: VietQrRawPayload | unknown | null | undefined,
  fallback: {
    orderCode: string;
    totalAmount: number;
    paymentExpiresAt?: string | null;
  }
): VietQrDisplayInfo | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as VietQrRawPayload;
  const emvPayload =
    obj.qrPayload ||
    obj.qrContent ||
    obj.qrString ||
    obj.emvQr ||
    obj.emvPayload ||
    obj.payload ||
    obj.qrCode ||
    null;

  const qrDataUrl = obj.qrDataUrl || obj.qrImageUrl || null;
  const qrSvg = obj.qrSvg || null;

  const bankCode = obj.bankCode || null;
  const bankBin = obj.bankBin || null;
  const bankName = obj.bankName || null;
  const accountNumber = obj.accountNumber || null;
  const accountName = obj.accountName || obj.accountHolder || null;
  const amount =
    typeof obj.amount === 'number' && Number.isFinite(obj.amount) && obj.amount > 0
      ? obj.amount
      : fallback.totalAmount;
  const transferContent =
    (
      obj.transferContent ||
      obj.content ||
      obj.memo ||
      obj.addInfo ||
      obj.description ||
      ''
    ).trim() || fallback.orderCode;
  const paymentNote = (obj.paymentNote || obj.note || '').trim() || null;
  const expiresAt = obj.expiresAt || fallback.paymentExpiresAt || null;

  return {
    emvPayload,
    qrDataUrl,
    qrSvg,
    bankCode,
    bankBin,
    bankName,
    accountNumber,
    accountName,
    amount,
    transferContent,
    paymentNote,
    expiresAt,
  };
}

export function shouldStopPaymentPolling(state?: {
  paymentStatus?: PaymentStatus | string | null;
  orderStatus?: OrderStatus | string | null;
  isExpired?: boolean | null;
} | null): boolean {
  if (!state) return false;
  if (state.paymentStatus === 'PAID' || state.paymentStatus === 'REFUNDED') {
    return true;
  }
  if (state.orderStatus === 'PAID' || state.orderStatus === 'CANCELLED') {
    return true;
  }
  if (state.isExpired === true) {
    return true;
  }
  return false;
}

export function canRoleConfirmManualPayment(role?: Role | string | null): boolean {
  return role === 'ADMIN' || role === 'BRANCH_MANAGER';
}
