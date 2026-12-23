import type { OrderStatus, PaymentStatus } from '@/types/order';
import type { PaymentStatusEventPayload } from '@/types/payment';

export type PayosPanelViewState = 'WAITING' | 'PAID' | 'EXPIRED_OR_CANCELLED';

export interface PayosStateInput {
  paymentStatus?: PaymentStatus | string | null;
  orderStatus?: OrderStatus | string | null;
  isExpired?: boolean | null;
  socketStatus?: PaymentStatusEventPayload['status'] | null;
}

/**
 * Pure state machine for the live payOS customer payment panel.
 * Precedence: PAID always wins -> EXPIRED/CANCELLED -> WAITING.
 */
export function derivePayosPanelState(input: PayosStateInput): PayosPanelViewState {
  if (
    input.socketStatus === 'PAID' ||
    input.paymentStatus === 'PAID' ||
    input.orderStatus === 'PAID'
  ) {
    return 'PAID';
  }

  if (
    input.socketStatus === 'EXPIRED' ||
    input.socketStatus === 'CANCELLED' ||
    input.isExpired === true ||
    input.orderStatus === 'CANCELLED'
  ) {
    return 'EXPIRED_OR_CANCELLED';
  }

  return 'WAITING';
}

export function shouldStopPayosPolling(input: PayosStateInput): boolean {
  return derivePayosPanelState(input) !== 'WAITING';
}

export function isPayosNotConfiguredError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const axiosLike = err as {
    response?: { status?: number; data?: { code?: unknown; message?: unknown } };
    code?: unknown;
    message?: unknown;
  };
  const dataCode = String(axiosLike.response?.data?.code ?? '').trim();
  if (dataCode === 'payos_not_configured') return true;
  const msg = String(axiosLike.response?.data?.message ?? axiosLike.message ?? '');
  if (msg.includes('payos_not_configured')) return true;
  if (axiosLike.response?.status === 503 && msg.toLowerCase().includes('payos')) {
    return true;
  }
  return false;
}

/**
 * Formats remaining milliseconds until `expiresAt` as `HH:MM:SS` or `MM:SS`.
 * Returns `null` when `expiresAt` is absent or invalid.
 */
export function formatPayosCountdown(
  expiresAt?: string | null,
  nowMs: number = Date.now()
): { label: string; expired: boolean; remainingSeconds: number } | null {
  if (!expiresAt) return null;
  const targetMs = new Date(expiresAt).getTime();
  if (!Number.isFinite(targetMs)) return null;

  const remainingSeconds = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  if (remainingSeconds <= 0) {
    return { label: '00:00', expired: true, remainingSeconds: 0 };
  }

  const hours = Math.floor(remainingSeconds / 3600);
  const mins = Math.floor((remainingSeconds % 3600) / 60);
  const secs = remainingSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  return {
    label: hours > 0 ? `${pad(hours)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`,
    expired: false,
    remainingSeconds,
  };
}
