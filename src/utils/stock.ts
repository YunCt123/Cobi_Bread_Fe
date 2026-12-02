import type {
  BranchAvailabilitySnapshot,
  ProductAvailability,
} from '@/types/inventory';

export interface StockClampResult {
  quantity: number;
  clamped: boolean;
  outOfStock: boolean;
  maxAllowed: number;
}

export interface CartStockValidationItem {
  productId: string;
  name: string;
  quantity: number;
}

export type CartStockIssueReason = 'OUT_OF_STOCK' | 'EXCEEDS_STOCK' | 'STALE_PRODUCT';

export interface CartStockIssue {
  productId: string;
  productName: string;
  requestedQty: number;
  availableQty: number;
  reason: CartStockIssueReason;
}

export interface CartStockValidationResult {
  isValid: boolean;
  issues: CartStockIssue[];
}

export interface ProductStockResolution {
  exists: boolean;
  availableQty: number;
  isOutOfStock: boolean;
}

export interface AddToCartGuardResult {
  allowed: boolean;
  reason: 'OUT_OF_STOCK' | 'EXCEEDS_STOCK' | null;
  maxAllowed: number | null;
}

export function sanitizeAvailableQty(value: unknown): number {
  const num = Math.floor(Number(value));
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function normalizeAvailabilityItem(
  raw: Record<string, unknown>,
  fallbackBranchId = '',
  fallbackBranchName = ''
): ProductAvailability | null {
  const productId = String(raw.productId || raw.id || '').trim();
  if (!productId) return null;

  const availableQty = sanitizeAvailableQty(
    raw.availableQty ?? raw.totalAvailable ?? raw.quantity ?? 0
  );

  return {
    branchId: String(raw.branchId || fallbackBranchId || ''),
    branchName: String(raw.branchName || fallbackBranchName || ''),
    productId,
    productName: String(raw.productName || raw.name || ''),
    sku: String(raw.sku || ''),
    totalAvailable: availableQty,
    availableQty,
    isOutOfStock: availableQty <= 0,
    inTransitQty: sanitizeAvailableQty(raw.inTransitQty ?? 0),
    batchesCount: sanitizeAvailableQty(raw.batchesCount ?? 0),
    earliestExpiry: typeof raw.earliestExpiry === 'string' ? raw.earliestExpiry : null,
    activeBatches: Array.isArray(raw.activeBatches)
      ? (raw.activeBatches as ProductAvailability['activeBatches'])
      : [],
  };
}

export function parseBranchAvailabilityResponse(
  raw: unknown,
  fallbackBranchId = ''
): BranchAvailabilitySnapshot {
  // Unwrap `{ data: ... }` envelope if present
  const unwrapped =
    raw &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    'data' in raw &&
    (raw as { data?: unknown }).data !== undefined
      ? (raw as { data: unknown }).data
      : raw;

  const availabilityMap: Record<string, number> = {};
  const items: ProductAvailability[] = [];

  if (Array.isArray(unwrapped)) {
    for (const entry of unwrapped) {
      if (!entry || typeof entry !== 'object') continue;
      const item = normalizeAvailabilityItem(
        entry as Record<string, unknown>,
        fallbackBranchId
      );
      if (item) {
        items.push(item);
        availabilityMap[item.productId] = item.availableQty ?? item.totalAvailable;
      }
    }
    return {
      branchId: items[0]?.branchId || fallbackBranchId,
      branchName: items[0]?.branchName || undefined,
      region: null,
      items,
      availabilityMap,
    };
  }

  if (!unwrapped || typeof unwrapped !== 'object') {
    return {
      branchId: fallbackBranchId,
      items: [],
      availabilityMap: {},
    };
  }

  const obj = unwrapped as Record<string, unknown>;
  const branchId = String(obj.branchId || fallbackBranchId || '');
  const branchName = typeof obj.branchName === 'string' ? obj.branchName : undefined;
  const region = typeof obj.region === 'string' ? obj.region : null;

  // 1. Parse explicit availabilityMap first (primary contract)
  if (
    obj.availabilityMap &&
    typeof obj.availabilityMap === 'object' &&
    !Array.isArray(obj.availabilityMap)
  ) {
    for (const [prodId, qty] of Object.entries(
      obj.availabilityMap as Record<string, unknown>
    )) {
      const cleanId = String(prodId).trim();
      if (cleanId) {
        availabilityMap[cleanId] = sanitizeAvailableQty(qty);
      }
    }
  }

  // 2. Parse items[] array & fill fallback entries into availabilityMap
  if (Array.isArray(obj.items)) {
    for (const rawItem of obj.items) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const item = normalizeAvailabilityItem(
        rawItem as Record<string, unknown>,
        branchId,
        branchName
      );
      if (item) {
        items.push(item);
        if (!Object.prototype.hasOwnProperty.call(availabilityMap, item.productId)) {
          availabilityMap[item.productId] = item.availableQty ?? item.totalAvailable;
        }
      }
    }
  } else if ('productId' in obj) {
    // 3. Single ProductAvailability fallback
    const single = normalizeAvailabilityItem(obj, branchId, branchName);
    if (single) {
      items.push(single);
      availabilityMap[single.productId] = single.availableQty ?? single.totalAvailable;
    }
  }

  return {
    branchId,
    branchName,
    region,
    items,
    availabilityMap,
  };
}

export function resolveProductStockFromSnapshot(
  snapshot: BranchAvailabilitySnapshot | null | undefined,
  productId: string
): ProductStockResolution {
  if (!snapshot || !productId) {
    return { exists: false, availableQty: 0, isOutOfStock: true };
  }

  if (Object.prototype.hasOwnProperty.call(snapshot.availabilityMap, productId)) {
    const qty = sanitizeAvailableQty(snapshot.availabilityMap[productId]);
    return {
      exists: true,
      availableQty: qty,
      isOutOfStock: qty <= 0,
    };
  }

  const matchedItem = snapshot.items.find((entry) => entry.productId === productId);
  if (matchedItem) {
    const qty = sanitizeAvailableQty(
      matchedItem.availableQty ?? matchedItem.totalAvailable ?? 0
    );
    return {
      exists: true,
      availableQty: qty,
      isOutOfStock: qty <= 0,
    };
  }

  return { exists: false, availableQty: 0, isOutOfStock: true };
}

export function canAddProductToCart(
  currentInCart: number,
  addQty: number,
  availableQty: number | null | undefined
): AddToCartGuardResult {
  if (availableQty === null || availableQty === undefined) {
    return { allowed: true, reason: null, maxAllowed: null };
  }

  const safeMax = sanitizeAvailableQty(availableQty);
  const safeInCart = Math.max(0, Math.floor(Number(currentInCart) || 0));
  const safeAdd = Math.max(1, Math.floor(Number(addQty) || 1));

  if (safeMax <= 0) {
    return { allowed: false, reason: 'OUT_OF_STOCK', maxAllowed: 0 };
  }

  if (safeInCart + safeAdd > safeMax) {
    return { allowed: false, reason: 'EXCEEDS_STOCK', maxAllowed: safeMax };
  }

  return { allowed: true, reason: null, maxAllowed: safeMax };
}

export function clampQuantityToStock(
  requestedQty: number,
  availableQty: number
): StockClampResult {
  const safeMax = sanitizeAvailableQty(availableQty);
  const rawRequested = Math.floor(Number(requestedQty));

  if (safeMax <= 0) {
    return {
      quantity: 0,
      clamped: Number.isFinite(rawRequested) ? rawRequested > 0 : true,
      outOfStock: true,
      maxAllowed: 0,
    };
  }

  const safeRequested =
    Number.isFinite(rawRequested) && rawRequested >= 1 ? rawRequested : 1;

  if (safeRequested > safeMax) {
    return {
      quantity: safeMax,
      clamped: true,
      outOfStock: false,
      maxAllowed: safeMax,
    };
  }

  return {
    quantity: safeRequested,
    clamped: false,
    outOfStock: false,
    maxAllowed: safeMax,
  };
}

export function validateCartStockForBranch(
  items: CartStockValidationItem[],
  availabilitySource: Map<string, number> | BranchAvailabilitySnapshot
): CartStockValidationResult {
  const issues: CartStockIssue[] = [];
  const isSnapshot = !(availabilitySource instanceof Map);
  const snapshotHasCatalog =
    isSnapshot &&
    (Object.keys(availabilitySource.availabilityMap).length > 0 ||
      availabilitySource.items.length > 0);

  for (const item of items) {
    const requestedQty = Math.max(1, Math.floor(Number(item.quantity) || 1));

    if (isSnapshot) {
      const resolved = resolveProductStockFromSnapshot(availabilitySource, item.productId);
      if (!resolved.exists && snapshotHasCatalog) {
        issues.push({
          productId: item.productId,
          productName: item.name,
          requestedQty,
          availableQty: 0,
          reason: 'STALE_PRODUCT',
        });
        continue;
      }

      if (resolved.availableQty <= 0) {
        issues.push({
          productId: item.productId,
          productName: item.name,
          requestedQty,
          availableQty: 0,
          reason: 'OUT_OF_STOCK',
        });
      } else if (requestedQty > resolved.availableQty) {
        issues.push({
          productId: item.productId,
          productName: item.name,
          requestedQty,
          availableQty: resolved.availableQty,
          reason: 'EXCEEDS_STOCK',
        });
      }
      continue;
    }

    const availableQty = sanitizeAvailableQty(availabilitySource.get(item.productId) ?? 0);
    if (availableQty <= 0) {
      issues.push({
        productId: item.productId,
        productName: item.name,
        requestedQty,
        availableQty: 0,
        reason: 'OUT_OF_STOCK',
      });
    } else if (requestedQty > availableQty) {
      issues.push({
        productId: item.productId,
        productName: item.name,
        requestedQty,
        availableQty,
        reason: 'EXCEEDS_STOCK',
      });
    }
  }

  return {
    isValid: issues.length === 0,
    issues,
  };
}
