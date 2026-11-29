import type { Locale } from '@/stores/language.store';

function toSafeNumber(value?: number | string | null): number {
  if (value === null || value === undefined || value === '') return 0;
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : 0;
}

export function formatNumber(
  value?: number | string | null,
  locale: Locale = 'vi'
): string {
  const safe = toSafeNumber(value);
  return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'vi-VN').format(safe);
}

export function formatVND(
  price?: number | string | null,
  locale: Locale = 'vi'
): string {
  return formatNumber(price, locale) + '₫';
}

export function formatCurrencyVND(
  value?: number | string | null,
  locale: Locale = 'vi'
): string {
  return formatVND(value, locale);
}

export function formatPercent(
  value?: number | string | null,
  digits = 1
): string {
  const safe = toSafeNumber(value);
  const factor = Math.pow(10, Math.max(0, digits));
  const rounded = Math.round(safe * factor) / factor;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(digits);
}

export function formatDateTime(iso?: string | null, locale: Locale = 'vi'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString(locale === 'en' ? 'en-US' : 'vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(iso?: string | null, locale: Locale = 'vi'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString(locale === 'en' ? 'en-US' : 'vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function isBatchExpiringWithinHours(expiresAt?: string | null, maxHours = 48): boolean {
  if (!expiresAt) return false;
  const expMs = new Date(expiresAt).getTime();
  if (Number.isNaN(expMs)) return false;
  const nowMs = new Date().getTime();
  const diffHours = (expMs - nowMs) / (1000 * 60 * 60);
  return diffHours <= maxHours;
}

export function isDateWithinDays(isoDate?: string | null, days = 7): boolean {
  if (!isoDate) return false;
  const createdMs = new Date(isoDate).getTime();
  if (Number.isNaN(createdMs)) return false;
  const cutoffMs = new Date().getTime() - days * 24 * 60 * 60 * 1000;
  return createdMs >= cutoffMs;
}
