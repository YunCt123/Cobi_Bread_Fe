export interface PosCartItem {
  productId: string;
  name: string;
  nameEn?: string | null;
  sku: string;
  image?: string;
  unitPrice: number;
  quantity: number;
}

export interface PosAddableProduct {
  productId: string;
  name: string;
  nameEn?: string | null;
  sku: string;
  image?: string;
  unitPrice: number;
  availableQty: number;
}

export function addPosCartItem(
  current: readonly PosCartItem[],
  product: PosAddableProduct
): {
  items: PosCartItem[];
  status: 'ADDED' | 'OUT_OF_STOCK' | 'MAX_REACHED';
} {
  const maxQty = Math.max(0, Math.floor(product.availableQty || 0));
  if (maxQty <= 0) {
    return { items: [...current], status: 'OUT_OF_STOCK' };
  }

  const existing = current.find((item) => item.productId === product.productId);
  if (existing) {
    if (existing.quantity >= maxQty) {
      return { items: [...current], status: 'MAX_REACHED' };
    }
    return {
      status: 'ADDED',
      items: current.map((item) =>
        item.productId === product.productId
          ? { ...item, quantity: item.quantity + 1 }
          : item
      ),
    };
  }

  return {
    status: 'ADDED',
    items: [
      ...current,
      {
        productId: product.productId,
        name: product.name,
        nameEn: product.nameEn,
        sku: product.sku,
        image: product.image,
        unitPrice: product.unitPrice,
        quantity: 1,
      },
    ],
  };
}

export function updatePosCartItemQty(
  current: readonly PosCartItem[],
  productId: string,
  nextQty: number,
  availableQty: number
): {
  items: PosCartItem[];
  clamped: boolean;
} {
  const normalizedNext = Math.floor(Number.isFinite(nextQty) ? nextQty : 0);
  if (normalizedNext <= 0) {
    return {
      items: current.filter((item) => item.productId !== productId),
      clamped: false,
    };
  }

  const maxQty = Math.max(0, Math.floor(availableQty || 0));
  if (maxQty <= 0) {
    return {
      items: current.filter((item) => item.productId !== productId),
      clamped: true,
    };
  }

  const clampedQty = Math.min(normalizedNext, maxQty);
  return {
    clamped: clampedQty !== normalizedNext,
    items: current.map((item) =>
      item.productId === productId ? { ...item, quantity: clampedQty } : item
    ),
  };
}
