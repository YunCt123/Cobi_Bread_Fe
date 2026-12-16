import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { B2bRfqItemInput } from '@/types/b2b';
import type { Product, StorageType } from '@/types/product';

export interface B2bQuoteCartItem {
  productId: string;
  slug: string;
  sku: string;
  name: string;
  nameEn?: string | null;
  categoryId: string;
  categoryName: string;
  categoryNameEn?: string | null;
  price: number;
  storageType: StorageType;
  image?: string;
  quantity: number;
}

export const DEFAULT_B2B_ITEM_QTY = 50;

export function deriveInterestsFromQuoteItems(
  items: B2bQuoteCartItem[],
  locale: 'vi' | 'en' = 'vi'
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of items) {
    const label =
      locale === 'en' && item.categoryNameEn?.trim()
        ? item.categoryNameEn.trim()
        : item.categoryName.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(label);
    }
  }
  return result;
}

export function buildRfqItemsPayload(items: B2bQuoteCartItem[]): B2bRfqItemInput[] {
  return items.map((item) => ({
    productId: item.productId,
    quantity: Number.isFinite(item.quantity) && item.quantity > 0 ? Math.floor(item.quantity) : null,
  }));
}

interface B2bQuoteState {
  items: B2bQuoteCartItem[];
  toggleItem: (product: Product) => boolean;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearItems: () => void;
}

const memoryStorage = (() => {
  const map = new Map<string, string>();
  return {
    getItem: (name: string) => map.get(name) ?? null,
    setItem: (name: string, value: string) => {
      map.set(name, value);
    },
    removeItem: (name: string) => {
      map.delete(name);
    },
  };
})();

export const useB2bQuoteStore = create<B2bQuoteState>()(
  persist(
    (set, get) => ({
      items: [],

      toggleItem: (product: Product) => {
        const existing = get().items.some((i) => i.productId === product.id);
        if (existing) {
          set((state) => ({
            items: state.items.filter((i) => i.productId !== product.id),
          }));
          return false;
        }

        const rawImages = product.images;
        const primaryImage = Array.isArray(rawImages)
          ? rawImages[0]
          : typeof rawImages === 'string'
          ? rawImages
          : undefined;

        const nextItem: B2bQuoteCartItem = {
          productId: product.id,
          slug: product.slug,
          sku: product.sku,
          name: product.name,
          nameEn: product.nameEn ?? null,
          categoryId: product.categoryId,
          categoryName: product.category?.name || '',
          categoryNameEn: product.category?.nameEn ?? null,
          price: product.price,
          storageType: product.storageType,
          image: primaryImage,
          quantity: DEFAULT_B2B_ITEM_QTY,
        };

        set((state) => ({
          items: [...state.items, nextItem],
        }));
        return true;
      },

      updateQuantity: (productId: string, quantity: number) => {
        const normalized = Number.isFinite(quantity)
          ? Math.max(1, Math.min(100000, Math.floor(quantity)))
          : 1;
        set((state) => ({
          items: state.items.map((item) =>
            item.productId === productId ? { ...item, quantity: normalized } : item
          ),
        }));
      },

      removeItem: (productId: string) => {
        set((state) => ({
          items: state.items.filter((item) => item.productId !== productId),
        }));
      },

      clearItems: () => {
        set({ items: [] });
      },
    }),
    {
      name: 'cobi-b2b-quote-cart',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined' && window.localStorage
          ? window.localStorage
          : memoryStorage
      ),
    }
  )
);
