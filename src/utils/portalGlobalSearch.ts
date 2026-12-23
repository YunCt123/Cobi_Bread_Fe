import type { PortalRoleMode } from '@/utils/portalDeepLinks';

export interface GlobalSearchCapabilities {
  orders: boolean;
  products: boolean;
  users: boolean;
}

/**
 * Defines which resources the header global search can query per portal role
 * so MANAGER and STAFF never fire forbidden admin endpoints (403).
 */
export function getGlobalSearchCapabilities(
  role: PortalRoleMode
): GlobalSearchCapabilities {
  if (role === 'ADMIN') {
    return { orders: true, products: true, users: true };
  }
  if (role === 'MANAGER') {
    return { orders: true, products: true, users: false };
  }
  return { orders: true, products: false, users: false };
}

export function getNextSearchResultIndex(
  currentIndex: number,
  total: number,
  direction: 'up' | 'down'
): number {
  if (total <= 0) return -1;
  if (direction === 'down') {
    if (currentIndex < 0 || currentIndex >= total - 1) return 0;
    return currentIndex + 1;
  }
  if (currentIndex <= 0) return total - 1;
  return currentIndex - 1;
}
