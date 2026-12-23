import type { Role } from '@/types/auth';
import type { OrderSource } from '@/types/order';
import type { ProductBranchPricing } from '@/types/nearExpiry';

export interface ProductPricingSource {
  price: number;
  retailPrice?: number | null;
  wholesalePrice?: number | null;
  effectiveWholesalePrice?: number | null;
  b2bPrice?: number | null;
  branchPricing?: ProductBranchPricing | null;
}

export interface ResolvedProductPricing {
  displayPrice: number;
  retailPrice: number;
  originalPrice: number;
  discountPercent: number;
  isWholesale: boolean;
  isNearExpiry: boolean;
  showRetailStrikethrough: boolean;
}

function toFiniteNonNegative(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

/**
 * Resolves unit price for Storefront product display.
 * - Backend is ALWAYS the source of truth: FE never invents a discount.
 * - Near-expiry pricing (`branchPricing.isNearExpiryApplied`) is honored strictly as BE returned it.
 * - Wholesale pricing & "Giá sỉ" badge are ONLY shown when userRole === 'B2B'
 *   AND BE explicitly returned wholesale fields.
 * - Guests / CUSTOMER / other roles strictly see retail price (or BE near-expiry price) with zero wholesale leakage.
 */
export function resolveProductPricing(
  product: ProductPricingSource,
  userRole?: Role | string | null
): ResolvedProductPricing {
  const basePrice = toFiniteNonNegative(product.price) ?? 0;
  const explicitRetail = toFiniteNonNegative(product.retailPrice);
  const retailPrice =
    explicitRetail !== null && explicitRetail > 0 ? explicitRetail : basePrice;

  const bp = product.branchPricing;
  const nearExpiryApplied = Boolean(
    bp &&
      bp.isNearExpiryApplied &&
      Number.isFinite(bp.discountPercent) &&
      bp.discountPercent > 0 &&
      Number.isFinite(bp.effectivePrice) &&
      bp.effectivePrice >= 0
  );

  if (nearExpiryApplied && bp) {
    const originalPrice = toFiniteNonNegative(bp.originalPrice) ?? retailPrice;
    const effectivePrice = toFiniteNonNegative(bp.effectivePrice) ?? retailPrice;
    return {
      displayPrice: effectivePrice,
      retailPrice,
      originalPrice,
      discountPercent: Math.round(bp.discountPercent),
      isWholesale: false,
      isNearExpiry: true,
      showRetailStrikethrough: originalPrice > effectivePrice,
    };
  }

  if (userRole !== 'B2B') {
    return {
      displayPrice: retailPrice,
      retailPrice,
      originalPrice: retailPrice,
      discountPercent: 0,
      isWholesale: false,
      isNearExpiry: false,
      showRetailStrikethrough: false,
    };
  }

  const wholesaleCandidate =
    toFiniteNonNegative(product.effectiveWholesalePrice) ??
    toFiniteNonNegative(product.b2bPrice) ??
    toFiniteNonNegative(product.wholesalePrice) ??
    (explicitRetail !== null && basePrice < explicitRetail ? basePrice : null);

  if (wholesaleCandidate === null) {
    return {
      displayPrice: retailPrice,
      retailPrice,
      originalPrice: retailPrice,
      discountPercent: 0,
      isWholesale: false,
      isNearExpiry: false,
      showRetailStrikethrough: false,
    };
  }

  return {
    displayPrice: wholesaleCandidate,
    retailPrice,
    originalPrice: retailPrice,
    discountPercent: 0,
    isWholesale: true,
    isNearExpiry: false,
    showRetailStrikethrough: retailPrice > wholesaleCandidate,
  };
}

export interface CartItemPricingSource {
  price: number;
  retailPrice?: number | null;
  wholesalePrice?: number | null;
}

/**
 * Resolves display price for an item stored in localStorage cart.
 * Prevents stale wholesale price from leaking if a B2B user logs out on the same browser.
 */
export function resolveCartItemPricing(
  item: CartItemPricingSource,
  userRole?: Role | string | null
): ResolvedProductPricing {
  const storedBase = toFiniteNonNegative(item.price) ?? 0;
  const storedRetail = toFiniteNonNegative(item.retailPrice);
  const retailPrice =
    storedRetail !== null && storedRetail > 0 ? storedRetail : storedBase;

  if (userRole !== 'B2B') {
    return {
      displayPrice: retailPrice,
      retailPrice,
      originalPrice: retailPrice,
      discountPercent: 0,
      isWholesale: false,
      isNearExpiry: false,
      showRetailStrikethrough: false,
    };
  }

  const storedWholesale = toFiniteNonNegative(item.wholesalePrice);
  if (storedWholesale !== null) {
    return {
      displayPrice: storedWholesale,
      retailPrice,
      originalPrice: retailPrice,
      discountPercent: 0,
      isWholesale: true,
      isNearExpiry: false,
      showRetailStrikethrough: retailPrice > storedWholesale,
    };
  }

  return {
    displayPrice: storedBase,
    retailPrice,
    originalPrice: storedBase,
    discountPercent: 0,
    isWholesale: false,
    isNearExpiry: false,
    showRetailStrikethrough: false,
  };
}

export function resolveOrderSource(order: {
  source?: string | null;
  staffId?: string | null;
  staff?: { id?: string } | null;
}): OrderSource {
  const normalized = String(order.source || '')
    .trim()
    .toUpperCase();
  if (normalized === 'B2B') return 'B2B';
  if (normalized === 'POS') return 'POS';
  if (normalized === 'RETAIL') return 'RETAIL';
  if (order.staffId || order.staff?.id) return 'POS';
  return 'RETAIL';
}
