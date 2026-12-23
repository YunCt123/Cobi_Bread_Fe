export type PortalRoleMode = 'ADMIN' | 'MANAGER' | 'STAFF';

/**
 * Builds a unified portal deep-link URL using `?highlight=<codeOrId>`
 * so notifications, dashboards, and reports open directly to the exact record.
 */
export function buildPortalOrderLink(role: PortalRoleMode, orderRef: string): string {
  const base =
    role === 'ADMIN'
      ? '/admin/orders'
      : role === 'STAFF'
      ? '/staff/orders'
      : '/manager/orders';
  return `${base}?highlight=${encodeURIComponent(orderRef)}`;
}

export function buildPortalBatchLink(
  role: PortalRoleMode,
  batchRef: string
): string {
  // STAFF does not have an inventory page; fall back to staff orders if ever called.
  if (role === 'STAFF') {
    return '/staff/stock-reports';
  }
  const base = role === 'ADMIN' ? '/admin/inventory' : '/manager/inventory';
  return `${base}?highlight=${encodeURIComponent(batchRef)}`;
}

export function buildPortalProductLink(productRef: string): string {
  return `/admin/products?highlight=${encodeURIComponent(productRef)}`;
}

export function buildPortalRfqLink(rfqRef: string): string {
  return `/admin/b2b-rfq?highlight=${encodeURIComponent(rfqRef)}`;
}

export function buildPortalUserLink(userRef: string): string {
  return `/admin/users?highlight=${encodeURIComponent(userRef)}`;
}
