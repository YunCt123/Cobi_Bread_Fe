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

export type OrderTabGroupParam =
  | 'ALL'
  | 'PENDING_GROUP'
  | 'PREPARING_GROUP'
  | 'SHIPPING_GROUP'
  | 'COMPLETED_GROUP'
  | 'CANCELLED_GROUP'
  | 'ARCHIVED_GROUP';

export type InventoryTabParam =
  | 'ALL'
  | 'IN_TRANSIT'
  | 'AVAILABLE'
  | 'EXPIRED'
  | 'DISPOSED'
  | 'NEAR_EXPIRY'
  | 'LOW_STOCK';

const VALID_ORDER_TABS = new Set<OrderTabGroupParam>([
  'ALL',
  'PENDING_GROUP',
  'PREPARING_GROUP',
  'SHIPPING_GROUP',
  'COMPLETED_GROUP',
  'CANCELLED_GROUP',
  'ARCHIVED_GROUP',
]);

const VALID_INVENTORY_TABS = new Set<InventoryTabParam>([
  'ALL',
  'IN_TRANSIT',
  'AVAILABLE',
  'EXPIRED',
  'DISPOSED',
  'NEAR_EXPIRY',
  'LOW_STOCK',
]);

export function mapOrderStatusToTabGroup(
  statusOrTab?: string | null
): OrderTabGroupParam {
  const key = String(statusOrTab || '').trim().toUpperCase();
  if (VALID_ORDER_TABS.has(key as OrderTabGroupParam)) {
    return key as OrderTabGroupParam;
  }
  switch (key) {
    case 'PENDING':
      return 'PENDING_GROUP';
    case 'CONFIRMED':
    case 'PROCESSING':
      return 'PREPARING_GROUP';
    case 'SHIPPING':
      return 'SHIPPING_GROUP';
    case 'DELIVERED':
      return 'COMPLETED_GROUP';
    case 'CANCELLED':
      return 'CANCELLED_GROUP';
    default:
      return 'ALL';
  }
}

export function parseInventoryTabParam(tab?: string | null): InventoryTabParam {
  const key = String(tab || '').trim().toUpperCase();
  return VALID_INVENTORY_TABS.has(key as InventoryTabParam)
    ? (key as InventoryTabParam)
    : 'ALL';
}

export function buildPortalOrdersFilterLink(
  role: PortalRoleMode,
  opts?: {
    tab?: OrderTabGroupParam;
    status?: string;
    source?: string;
    branchId?: string;
  }
): string {
  const base =
    role === 'ADMIN'
      ? '/admin/orders'
      : role === 'STAFF'
      ? '/staff/orders'
      : '/manager/orders';
  const params = new URLSearchParams();
  const resolvedTab = opts?.tab
    ? mapOrderStatusToTabGroup(opts.tab)
    : opts?.status
    ? mapOrderStatusToTabGroup(opts.status)
    : 'ALL';
  if (resolvedTab !== 'ALL') {
    params.set('tab', resolvedTab);
  }
  const sourceUpper = String(opts?.source || '').trim().toUpperCase();
  if (sourceUpper === 'RETAIL' || sourceUpper === 'POS' || sourceUpper === 'B2B') {
    params.set('source', sourceUpper);
  }
  const branch = String(opts?.branchId || '').trim();
  if (branch && branch.toLowerCase() !== 'all') {
    params.set('branchId', branch);
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function buildPortalInventoryFilterLink(
  role: 'ADMIN' | 'MANAGER',
  opts?: {
    tab?: InventoryTabParam;
    branchId?: string;
  }
): string {
  const base = role === 'ADMIN' ? '/admin/inventory' : '/manager/inventory';
  const params = new URLSearchParams();
  const tab = parseInventoryTabParam(opts?.tab);
  if (tab !== 'ALL') {
    params.set('tab', tab);
  }
  const branch = String(opts?.branchId || '').trim();
  if (branch && branch.toLowerCase() !== 'all') {
    params.set('branchId', branch);
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}
