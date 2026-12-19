import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import type { Order } from '@/types/order';
import type {
  CreatePosOrderInput,
  CreateStockReportInput,
  StaffSalesReport,
  StockReport,
  StockReportsMeta,
  StockReportStatus,
} from '@/types/staff';

function unwrapObject<T>(payload: T | { data?: T }): T {
  if (
    payload &&
    typeof payload === 'object' &&
    'data' in payload &&
    payload.data !== undefined &&
    !Array.isArray(payload.data)
  ) {
    return payload.data;
  }
  return payload as T;
}

export const staffService = {
  createPosOrder: async (payload: CreatePosOrderInput): Promise<Order> => {
    const { data } = await api.post<Order | { data?: Order }>(
      API_ENDPOINTS.STAFF.POS_ORDERS,
      payload
    );
    return unwrapObject(data);
  },

  listPosOrders: async (params?: {
    date?: string;
    from?: string;
    to?: string;
    branchId?: string;
    staffId?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    data: Order[];
    meta: { total: number; page: number; limit: number; totalPages: number };
  }> => {
    const cleanParams = params
      ? Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
        )
      : undefined;
    const { data } = await api.get<
      | {
          data?: Order[];
          meta?: { total: number; page: number; limit: number; totalPages: number };
        }
      | Order[]
    >(API_ENDPOINTS.STAFF.POS_ORDERS, {
      params: cleanParams && Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    });

    if (Array.isArray(data)) {
      return {
        data,
        meta: {
          total: data.length,
          page: params?.page ?? 1,
          limit: params?.limit ?? (data.length || 10),
          totalPages: data.length > 0 ? 1 : 0,
        },
      };
    }

    const list = Array.isArray(data?.data) ? data.data : [];
    return {
      data: list,
      meta: data?.meta ?? {
        total: list.length,
        page: params?.page ?? 1,
        limit: params?.limit ?? 10,
        totalPages: list.length > 0 ? 1 : 0,
      },
    };
  },

  cancelPosOrder: async (id: string): Promise<Order> => {
    const { data } = await api.patch<Order | { data?: Order }>(
      API_ENDPOINTS.STAFF.CANCEL_POS_ORDER(id)
    );
    return unwrapObject(data);
  },

  getSalesReport: async (params?: {
    date?: string;
    from?: string;
    to?: string;
    branchId?: string;
    staffId?: string;
  }): Promise<StaffSalesReport> => {
    const cleanParams = params
      ? Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
        )
      : undefined;
    const { data } = await api.get<StaffSalesReport | { data?: StaffSalesReport }>(
      API_ENDPOINTS.STAFF.SALES_REPORT,
      { params: cleanParams && Object.keys(cleanParams).length > 0 ? cleanParams : undefined }
    );
    return unwrapObject(data);
  },

  createStockReport: async (payload: CreateStockReportInput): Promise<StockReport> => {
    const { data } = await api.post<StockReport | { data?: StockReport }>(
      API_ENDPOINTS.STAFF.STOCK_REPORTS,
      payload
    );
    return unwrapObject(data);
  },

  listStockReports: async (params?: {
    branchId?: string;
    status?: StockReportStatus | string;
    page?: number;
    limit?: number;
  }): Promise<{ data: StockReport[]; meta: StockReportsMeta }> => {
    const cleanParams = params
      ? Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
        )
      : undefined;
    const { data } = await api.get<
      { data?: StockReport[]; meta?: StockReportsMeta } | StockReport[]
    >(API_ENDPOINTS.STAFF.STOCK_REPORTS, {
      params: cleanParams && Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    });

    if (Array.isArray(data)) {
      return {
        data,
        meta: {
          total: data.length,
          page: params?.page ?? 1,
          limit: params?.limit ?? (data.length || 10),
          totalPages: data.length > 0 ? 1 : 0,
        },
      };
    }

    const list = Array.isArray(data?.data) ? data.data : [];
    return {
      data: list,
      meta: data?.meta ?? {
        total: list.length,
        page: params?.page ?? 1,
        limit: params?.limit ?? 10,
        totalPages: list.length > 0 ? 1 : 0,
      },
    };
  },

  markStockReportRead: async (id: string): Promise<StockReport> => {
    const { data } = await api.patch<StockReport | { data?: StockReport }>(
      API_ENDPOINTS.STAFF.MARK_STOCK_REPORT_READ(id)
    );
    return unwrapObject(data);
  },
};

export const staffApi = staffService;
