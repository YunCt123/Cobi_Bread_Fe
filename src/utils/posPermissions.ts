import type { Role } from '@/types/auth';

export interface OrderStaffInfoLike {
  orderCode?: string | null;
  staffId?: string | null;
  staffName?: string | null;
  staff?: { id?: string; fullName?: string | null } | null;
  shippingAddress?: { type?: string } | null;
}

export interface StockReportOwnerLike {
  staffId?: string | null;
  staffName?: string | null;
  staff?: { id?: string; fullName?: string | null } | null;
}

export interface CurrentUserLike {
  id?: string | null;
  role?: Role | null;
}

export function resolveOrderStaffName(order: OrderStaffInfoLike): string | null {
  const direct = order.staffName?.trim();
  if (direct) return direct;
  const nested = order.staff?.fullName?.trim();
  return nested || null;
}

export function isPosOrder(order: OrderStaffInfoLike): boolean {
  if (order.orderCode && order.orderCode.toUpperCase().startsWith('POS-')) {
    return true;
  }
  if (order.shippingAddress?.type === 'POS') {
    return true;
  }
  return Boolean(order.staffId);
}

/**
 * Determines whether the currently logged-in user can edit / update status / cancel an order.
 * - ADMIN & BRANCH_MANAGER: allowed within their backend-scoped view.
 * - STAFF: strictly allowed ONLY on their own orders (`order.staffId === currentUser.id`).
 * - Other roles: never allowed.
 */
export function canUserModifyOrder(
  order: OrderStaffInfoLike,
  currentUser: CurrentUserLike | null | undefined
): boolean {
  if (!currentUser?.role) return false;
  if (currentUser.role === 'ADMIN' || currentUser.role === 'BRANCH_MANAGER') {
    return true;
  }
  if (currentUser.role === 'STAFF') {
    const orderStaffId = order.staffId || order.staff?.id || null;
    return Boolean(currentUser.id && orderStaffId && orderStaffId === currentUser.id);
  }
  return false;
}

export function isStockReportOwner(
  report: StockReportOwnerLike,
  currentUser: CurrentUserLike | null | undefined
): boolean {
  if (!currentUser?.id) return false;
  const reporterId = report.staffId || report.staff?.id || null;
  return Boolean(reporterId && reporterId === currentUser.id);
}

export function resolveStockReportReporterName(
  report: StockReportOwnerLike
): string | null {
  const direct = report.staffName?.trim();
  if (direct) return direct;
  const nested = report.staff?.fullName?.trim();
  return nested || null;
}
