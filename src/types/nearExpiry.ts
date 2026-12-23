import type { DeliveryType, OrderSource } from './order';

export interface NearExpiryDiscountRule {
  id?: string;
  branchId?: string;
  hoursBeforeExpiry: number;
  discountPercent: number;
  isActive: boolean;
  updatedById?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface NearExpiryDiscountConfig {
  branchId: string;
  programEnabled: boolean;
  applyToB2b: boolean;
  rules: NearExpiryDiscountRule[];
}

export interface PutNearExpiryDiscountConfigInput {
  programEnabled: boolean;
  applyToB2b?: boolean;
  rules: Array<{
    hoursBeforeExpiry: number;
    discountPercent: number;
    isActive?: boolean;
  }>;
}

export interface ProductBranchPricing {
  branchId: string;
  originalPrice: number;
  effectivePrice: number;
  discountPercent: number;
  nearExpiryDiscountAmount: number;
  isNearExpiryApplied: boolean;
  discountReason: string | null;
  availableQty?: number;
  isOutOfStock?: boolean;
  fefoBatchId?: string | null;
  fefoBatchCode?: string | null;
  fefoBatchQuantity?: number;
  fefoExpiresAt?: string | null;
  hoursRemaining?: number | null;
}

export interface QuoteOrderInput {
  branchId: string;
  items: Array<{ productId: string; quantity: number }>;
  deliveryType?: DeliveryType;
  discountAmount?: number;
}

export interface QuoteOrderItem {
  productId: string;
  productName: string;
  batchId: string;
  batchCode: string;
  expiresAt: string;
  quantity: number;
  originalUnitPrice: number;
  unitPrice: number;
  discountPercent: number;
  nearExpiryDiscountAmount: number;
  discountReason: string | null;
  lineTotal: number;
}

export interface QuoteOrderResponse {
  branchId: string;
  source: OrderSource;
  programEnabled: boolean;
  applyToB2b: boolean;
  deliveryType: DeliveryType;
  items: QuoteOrderItem[];
  originalSubtotal: number;
  nearExpiryDiscountTotal: number;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  quotedAt: string;
}
