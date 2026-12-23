import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import type {
  AdminBranchPaymentConfigRow,
  BranchQrAvailability,
  ConfirmManualPaymentInput,
  PendingTransferOrder,
  SupportedBank,
  TrackedOrderPaymentInfo,
  UpdateBranchPaymentConfigInput,
  UpsertBranchPaymentConfigInput,
} from '@/types/payment';

function unwrap<T>(payload: T | { data?: T }): T {
  if (
    payload &&
    typeof payload === 'object' &&
    'data' in payload &&
    payload.data !== undefined &&
    !Array.isArray(payload)
  ) {
    return payload.data;
  }
  return payload as T;
}

function unwrapArray<T>(payload: T[] | { data?: T[]; items?: T[] }): T[] {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.data)) return payload.data;
    if (Array.isArray(payload.items)) return payload.items;
  }
  return [];
}

export const paymentService = {
  getSupportedBanks: async (): Promise<SupportedBank[]> => {
    const { data } = await api.get<SupportedBank[] | { data?: SupportedBank[] }>(
      API_ENDPOINTS.PAYMENTS.BANKS
    );
    return unwrapArray(data);
  },

  getAllQrAvailability: async (branchId?: string): Promise<BranchQrAvailability[]> => {
    const { data } = await api.get<
      BranchQrAvailability[] | { data?: BranchQrAvailability[] }
    >(API_ENDPOINTS.PAYMENTS.QR_AVAILABILITY, {
      params: branchId ? { branchId } : undefined,
    });
    return unwrapArray(data);
  },

  getBranchQrAvailability: async (branchId: string): Promise<BranchQrAvailability> => {
    const { data } = await api.get<
      BranchQrAvailability | { data?: BranchQrAvailability }
    >(API_ENDPOINTS.PAYMENTS.BRANCH_QR_AVAILABILITY(branchId));
    return unwrap(data);
  },

  trackOrderPayment: async (params: {
    orderCode: string;
    email: string;
    includeQr?: boolean;
  }): Promise<TrackedOrderPaymentInfo> => {
    const { data } = await api.get<
      TrackedOrderPaymentInfo | { data?: TrackedOrderPaymentInfo }
    >(API_ENDPOINTS.PAYMENTS.TRACK, {
      params: {
        orderCode: params.orderCode,
        email: params.email,
        ...(params.includeQr ? { includeQr: 'true' } : {}),
      },
    });
    return unwrap(data);
  },

  listAdminBranchConfigs: async (): Promise<AdminBranchPaymentConfigRow[]> => {
    const { data } = await api.get<
      AdminBranchPaymentConfigRow[] | { data?: AdminBranchPaymentConfigRow[] }
    >(API_ENDPOINTS.PAYMENTS.BRANCH_CONFIGS);
    return unwrapArray(data);
  },

  getAdminBranchConfig: async (
    branchId: string
  ): Promise<AdminBranchPaymentConfigRow> => {
    const { data } = await api.get<
      AdminBranchPaymentConfigRow | { data?: AdminBranchPaymentConfigRow }
    >(API_ENDPOINTS.PAYMENTS.BRANCH_CONFIG_BY_ID(branchId));
    return unwrap(data);
  },

  upsertBranchConfig: async (
    branchId: string,
    payload: UpsertBranchPaymentConfigInput
  ): Promise<AdminBranchPaymentConfigRow> => {
    const { data } = await api.put<
      AdminBranchPaymentConfigRow | { data?: AdminBranchPaymentConfigRow }
    >(API_ENDPOINTS.PAYMENTS.BRANCH_CONFIG_BY_ID(branchId), payload);
    return unwrap(data);
  },

  updateBranchConfig: async (
    branchId: string,
    payload: UpdateBranchPaymentConfigInput
  ): Promise<AdminBranchPaymentConfigRow> => {
    const { data } = await api.patch<
      AdminBranchPaymentConfigRow | { data?: AdminBranchPaymentConfigRow }
    >(API_ENDPOINTS.PAYMENTS.BRANCH_CONFIG_BY_ID(branchId), payload);
    return unwrap(data);
  },

  toggleBranchConfig: async (
    branchId: string,
    isEnabled: boolean
  ): Promise<AdminBranchPaymentConfigRow> => {
    return paymentService.updateBranchConfig(branchId, { isEnabled });
  },

  deleteBranchConfig: async (
    branchId: string
  ): Promise<{ deleted?: boolean; message?: string }> => {
    const { data } = await api.delete<{ deleted?: boolean; message?: string }>(
      API_ENDPOINTS.PAYMENTS.BRANCH_CONFIG_BY_ID(branchId)
    );
    return data;
  },

  listPendingTransfers: async (params?: {
    branchId?: string;
    autoSweepExpired?: boolean;
  }): Promise<PendingTransferOrder[]> => {
    const cleanParams: Record<string, string> = {};
    if (params?.branchId && params.branchId !== 'ALL') {
      cleanParams.branchId = params.branchId;
    }
    if (params?.autoSweepExpired !== undefined) {
      cleanParams.autoSweepExpired = String(params.autoSweepExpired);
    }
    const { data } = await api.get<
      PendingTransferOrder[] | { data?: PendingTransferOrder[]; items?: PendingTransferOrder[] }
    >(API_ENDPOINTS.PAYMENTS.PENDING_TRANSFERS, {
      params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    });
    // BE listPendingTransfers returns `orderId` (not `id`); normalize so React keys and confirm modal always receive a valid id.
    return unwrapArray(data).map((row) => {
      const resolvedId = row.id || row.orderId || row.orderCode;
      return {
        ...row,
        id: resolvedId,
        orderId: row.orderId || row.id,
      };
    });
  },

  confirmManualPayment: async (
    orderId: string,
    payload?: ConfirmManualPaymentInput
  ): Promise<TrackedOrderPaymentInfo> => {
    const { data } = await api.post<
      TrackedOrderPaymentInfo | { data?: TrackedOrderPaymentInfo }
    >(API_ENDPOINTS.PAYMENTS.CONFIRM_ORDER(orderId), payload || {});
    return unwrap(data);
  },
};

export const paymentsApi = paymentService;
