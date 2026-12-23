import type { Order } from '@/types/order';
import type { User } from '@/types/user';
import { getApiErrorMessage } from '@/utils/error';

export type CancelledOrderActionType = 'restore' | 'recreate' | 'archive';

export interface CancelledOrderActionsAvailability {
  canRestore: boolean;
  canRecreate: boolean;
  canArchive: boolean;
}

export function isOrderArchived(order: Pick<Order, 'archivedAt'> | null | undefined): boolean {
  return Boolean(order?.archivedAt);
}

/**
 * Matches BE permissions on POST /orders/:id/restore, POST /orders/:id/recreate, PATCH /orders/:id/archive:
 * - Only orders with status === 'CANCELLED'.
 * - ADMIN: nationwide.
 * - BRANCH_MANAGER & STAFF: strictly orders belonging to their assigned branch.
 * - Archive action is hidden when order already has `archivedAt`.
 */
export function getCancelledOrderActionsAvailability(
  order: Pick<Order, 'status' | 'branchId' | 'branch' | 'archivedAt'> | null | undefined,
  user: Pick<User, 'role' | 'branchId'> | null | undefined
): CancelledOrderActionsAvailability {
  if (!order || order.status !== 'CANCELLED' || !user) {
    return { canRestore: false, canRecreate: false, canArchive: false };
  }

  let inScope = false;
  if (user.role === 'ADMIN') {
    inScope = true;
  } else if (user.role === 'BRANCH_MANAGER' || user.role === 'STAFF') {
    const orderBranchId = order.branchId || order.branch?.id || null;
    inScope = Boolean(user.branchId && orderBranchId && orderBranchId === user.branchId);
  }

  if (!inScope) {
    return { canRestore: false, canRecreate: false, canArchive: false };
  }

  return {
    canRestore: true,
    canRecreate: true,
    canArchive: !isOrderArchived(order),
  };
}

export function getCancelledOrderErrorMessage(
  err: unknown,
  fallback: string,
  action: CancelledOrderActionType
): string {
  const status = (err as { response?: { status?: number } })?.response?.status;
  const apiMsg = getApiErrorMessage(err, '');
  if (apiMsg) {
    return apiMsg;
  }
  if (status === 409 && action === 'restore') {
    return 'Không đủ tồn kho FEFO khả dụng tại chi nhánh để khôi phục đơn hàng này.';
  }
  if (status === 403) {
    return 'Bạn không có quyền thao tác với đơn hàng của chi nhánh khác.';
  }
  if (status === 404) {
    return 'Không tìm thấy đơn hàng này (có thể đã bị xóa hoặc cập nhật).';
  }
  return fallback;
}
