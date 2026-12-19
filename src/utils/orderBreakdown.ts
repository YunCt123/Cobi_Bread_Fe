import type { Locale } from '@/stores/language.store';
import type { DeliveryType } from '@/types/order';
import { formatCurrencyVND } from '@/utils/format';

export interface OrderMoneySource {
  subtotal?: number | null;
  shippingFee?: number | null;
  discountAmount?: number | null;
  totalAmount: number;
  items?: Array<{
    quantity: number;
    unitPrice: number;
    lineTotal?: number;
  }>;
}

export interface OrderMoneyBreakdown {
  itemsSubtotal: number;
  discount: number;
  shippingFee: number;
  totalAmount: number;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

/**
 * Compute consistent order money breakdown (subtotal, discount, shippingFee, totalAmount).
 * Prioritizes explicit `shippingFee` returned by backend; falls back to deriving it from
 * `totalAmount - itemsSubtotal + discount` for legacy orders without `shippingFee`.
 */
export function getOrderMoneyBreakdown(source: OrderMoneySource): OrderMoneyBreakdown {
  const computedSubtotal = (source.items ?? []).reduce((sum, item) => {
    const line =
      toFiniteNumber(item.lineTotal) ??
      Number(item.quantity || 0) * Number(item.unitPrice || 0);
    return sum + line;
  }, 0);

  const explicitSubtotal = toFiniteNumber(source.subtotal);
  const itemsSubtotal =
    explicitSubtotal !== null ? Math.max(0, explicitSubtotal) : Math.max(0, computedSubtotal);

  const discount = Math.max(0, toFiniteNumber(source.discountAmount) ?? 0);
  const totalAmount = Math.max(0, toFiniteNumber(source.totalAmount) ?? 0);

  const explicitShippingFee = toFiniteNumber(source.shippingFee);
  const shippingFee =
    explicitShippingFee !== null
      ? Math.max(0, explicitShippingFee)
      : Math.max(0, totalAmount - itemsSubtotal + discount);

  return {
    itemsSubtotal,
    discount,
    shippingFee,
    totalAmount,
  };
}

export function formatOrderShippingFee(
  shippingFee: number,
  deliveryType?: DeliveryType | null,
  locale: Locale = 'vi'
): string {
  if (shippingFee > 0) {
    return formatCurrencyVND(shippingFee, locale);
  }
  if (deliveryType === 'PICKUP') {
    return locale === 'en' ? 'Free (Pickup)' : 'Miễn phí (Nhận tại cửa hàng)';
  }
  const zeroLabel = formatCurrencyVND(0, locale);
  return locale === 'en' ? `Free (${zeroLabel})` : `Miễn phí (${zeroLabel})`;
}
