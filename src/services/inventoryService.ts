import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { parseBranchAvailabilityResponse } from '@/utils/stock';
import type {
  BatchStatus,
  BranchAvailabilitySnapshot,
  CreateInventoryBatchInput,
  InventoryAlertsResponse,
  InventoryBatch,
  ProductAvailability,
} from '@/types/inventory';

export interface InventoryBatchesMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  summary: {
    total: number;
    inTransit: number;
    available: number;
    expired: number;
    disposed: number;
    nearExpiry: number;
    urgent: number;
    lowStock: number;
  };
}

export const inventoryService = {
  getBatchesPaged: async (params: {
    branchId?: string;
    status?: BatchStatus;
    search?: string;
    nearExpiryOnly?: boolean;
    lowStockOnly?: boolean;
    page: number;
    limit: number;
  }): Promise<{ data: InventoryBatch[]; meta: InventoryBatchesMeta }> => {
    const { data } = await api.get<{
      data: InventoryBatch[];
      meta: InventoryBatchesMeta;
    }>(API_ENDPOINTS.INVENTORY.BATCHES, { params });
    return data;
  },

  getBatches: async (params?: {
    branchId?: string;
    productId?: string;
    status?: BatchStatus;
    includeExpired?: boolean;
    lang?: string;
  }): Promise<InventoryBatch[]> => {
    const { data } = await api.get<InventoryBatch[] | { data?: InventoryBatch[] }>(
      API_ENDPOINTS.INVENTORY.BATCHES,
      { params }
    );
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.data)) return data.data;
    return [];
  },

  getAvailability: async (
    branchId: string,
    productId?: string,
    lang?: string
  ): Promise<ProductAvailability> => {
    const { data } = await api.get<ProductAvailability>(
      API_ENDPOINTS.INVENTORY.AVAILABILITY,
      {
        params: {
          branchId,
          ...(productId ? { productId } : {}),
          ...(lang ? { lang } : {}),
        },
      }
    );
    return data;
  },

  getBranchAvailabilitySnapshot: async (
    branchId: string,
    lang?: string
  ): Promise<BranchAvailabilitySnapshot> => {
    const { data } = await api.get<unknown>(API_ENDPOINTS.INVENTORY.AVAILABILITY, {
      params: {
        branchId,
        ...(lang ? { lang } : {}),
      },
    });
    return parseBranchAvailabilityResponse(data, branchId);
  },

  getBranchAvailability: async (
    branchId: string,
    lang?: string
  ): Promise<ProductAvailability[]> => {
    const snapshot = await inventoryService.getBranchAvailabilitySnapshot(branchId, lang);
    return snapshot.items;
  },

  createBatch: async (payload: CreateInventoryBatchInput): Promise<InventoryBatch> => {
    const { data } = await api.post<InventoryBatch>(API_ENDPOINTS.INVENTORY.BATCHES, payload);
    return data;
  },

  receiveBatch: async (id: string): Promise<InventoryBatch> => {
    const { data } = await api.patch<InventoryBatch | { data?: InventoryBatch }>(
      API_ENDPOINTS.INVENTORY.RECEIVE_BATCH(id)
    );
    if (data && typeof data === 'object' && 'data' in data && data.data) {
      return data.data;
    }
    return data as InventoryBatch;
  },

  disposeBatch: async (id: string, reason: string): Promise<InventoryBatch> => {
    const { data } = await api.post<InventoryBatch | { data?: InventoryBatch }>(
      API_ENDPOINTS.INVENTORY.DISPOSE_BATCH(id),
      { reason: reason.trim() }
    );
    if (data && typeof data === 'object' && 'data' in data && data.data) {
      return data.data;
    }
    return data as InventoryBatch;
  },

  getAlerts: async (branchId?: string): Promise<InventoryAlertsResponse> => {
    const { data } = await api.get<InventoryAlertsResponse | { data?: InventoryAlertsResponse }>(
      API_ENDPOINTS.INVENTORY.ALERTS,
      { params: branchId ? { branchId } : undefined }
    );
    const payload =
      data && typeof data === 'object' && 'data' in data && data.data
        ? data.data
        : (data as InventoryAlertsResponse);
    return {
      generatedAt: payload?.generatedAt || new Date().toISOString(),
      expiringBatches: Array.isArray(payload?.expiringBatches) ? payload.expiringBatches : [],
      expiredBatches: Array.isArray(payload?.expiredBatches) ? payload.expiredBatches : [],
      lowStockProducts: Array.isArray(payload?.lowStockProducts) ? payload.lowStockProducts : [],
    };
  },

  updateBatchStatus: async (id: string, status: BatchStatus): Promise<InventoryBatch> => {
    const { data } = await api.patch<InventoryBatch>(
      `${API_ENDPOINTS.INVENTORY.BATCHES}/${id}/status`,
      { status }
    );
    return data;
  },
};

export const inventoryApi = inventoryService;
