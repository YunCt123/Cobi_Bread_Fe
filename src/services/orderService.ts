import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import type {
  CreateOrderInput,
  Order,
  OrderPackingSlip,
  OrderPaymentInfo,
  OrderSource,
  OrderStatus,
  VnpayCreatePaymentResponse,
  VnpayVerifyReturnResponse,
} from '@/types/order';
import type { QuoteOrderInput, QuoteOrderResponse } from '@/types/nearExpiry';

function unwrap<T>(payload: T | { data?: T }): T {
  if (payload && typeof payload === 'object' && 'data' in payload && payload.data !== undefined) {
    return payload.data;
  }
  return payload as T;
}

export interface OrdersMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  statusCounts: Record<string, number>;
  sourceCounts?: Record<'ALL' | OrderSource | string, number>;
  pendingOrders: Array<{ id: string; orderCode: string }>;
}

export const orderService = {
  quote: async (payload: QuoteOrderInput): Promise<QuoteOrderResponse> => {
    const { data } = await api.post<QuoteOrderResponse | { data?: QuoteOrderResponse }>(
      API_ENDPOINTS.ORDERS.QUOTE,
      payload
    );
    return unwrap(data);
  },
  create: async (payload: CreateOrderInput): Promise<Order> => {
    const { data } = await api.post<Order>(API_ENDPOINTS.ORDERS.BASE, payload);
    return data;
  },
  createOrder: async (payload: CreateOrderInput): Promise<Order> => {
    return orderService.create(payload);
  },
  getById: async (id: string, lang?: string): Promise<Order> => {
    const { data } = await api.get<Order | { data?: Order }>(API_ENDPOINTS.ORDERS.BY_ID(id), {
      params: lang ? { lang } : undefined,
    });
    return unwrap(data);
  },
  getMyOrders: async (langOrCtx?: string | unknown): Promise<Order[]> => {
    const lang = typeof langOrCtx === 'string' ? langOrCtx : undefined;
    const { data } = await api.get<Order[]>(API_ENDPOINTS.ORDERS.MY_ORDERS, {
      params: lang ? { lang } : undefined,
    });
    return data;
  },
  getAll: async (params?: {
    branchId?: string;
    staffId?: string;
    source?: OrderSource;
    posOnly?: boolean;
    status?: OrderStatus;
    includeArchived?: boolean;
    lang?: string;
  }): Promise<Order[]> => {
    const cleanParams = params
      ? Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
        )
      : undefined;
    const { data } = await api.get<Order[] | { data?: Order[] }>(API_ENDPOINTS.ORDERS.BASE, {
      params: cleanParams && Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    });
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.data)) return data.data;
    return [];
  },
  getAllPaged: async (params: {
    branchId?: string;
    staffId?: string;
    source?: OrderSource;
    posOnly?: boolean;
    statusGroup?: string;
    includeArchived?: boolean;
    search?: string;
    page: number;
    limit: number;
  }): Promise<{ data: Order[]; meta: OrdersMeta }> => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    );
    const { data } = await api.get<{ data: Order[]; meta: OrdersMeta }>(
      API_ENDPOINTS.ORDERS.BASE,
      { params: cleanParams }
    );
    return data;
  },
  getAllOrders: async (params?: {
    branchId?: string;
    status?: OrderStatus;
    lang?: string;
  }): Promise<Order[]> => {
    return orderService.getAll(params);
  },
  updateStatus: async (id: string, status: OrderStatus): Promise<Order> => {
    const { data } = await api.patch<Order>(API_ENDPOINTS.ORDERS.STATUS(id), { status });
    return data;
  },
  updateOrderStatus: async (id: string, status: OrderStatus): Promise<Order> => {
    return orderService.updateStatus(id, status);
  },
  assignBranch: async (id: string, branchId: string): Promise<Order> => {
    const { data } = await api.patch<Order>(API_ENDPOINTS.ORDERS.ASSIGN_BRANCH(id), {
      branchId,
    });
    return data;
  },
  restore: async (id: string): Promise<Order> => {
    const { data } = await api.post<Order | { data?: Order }>(
      API_ENDPOINTS.ORDERS.RESTORE(id)
    );
    return unwrap(data);
  },
  recreate: async (id: string): Promise<Order> => {
    const { data } = await api.post<Order | { data?: Order }>(
      API_ENDPOINTS.ORDERS.RECREATE(id)
    );
    return unwrap(data);
  },
  archive: async (id: string): Promise<Order> => {
    const { data } = await api.patch<Order | { data?: Order }>(
      API_ENDPOINTS.ORDERS.ARCHIVE(id)
    );
    return unwrap(data);
  },
  getPackingSlip: async (id: string, lang?: string): Promise<OrderPackingSlip> => {
    const { data } = await api.get<OrderPackingSlip | { data?: OrderPackingSlip }>(
      API_ENDPOINTS.ORDERS.PACKING_SLIP(id),
      { params: lang ? { lang } : undefined }
    );
    return unwrap(data);
  },
  createVnpayPayment: async (id: string): Promise<VnpayCreatePaymentResponse> => {
    const { data } = await api.post<
      VnpayCreatePaymentResponse | { data?: VnpayCreatePaymentResponse }
    >(API_ENDPOINTS.ORDERS.PAY_VNPAY(id));
    return unwrap(data);
  },
  getPaymentInfo: async (id: string, includeQr?: boolean): Promise<OrderPaymentInfo> => {
    const { data } = await api.get<OrderPaymentInfo | { data?: OrderPaymentInfo }>(
      API_ENDPOINTS.ORDERS.PAYMENT_INFO(id),
      { params: includeQr ? { includeQr: 'true' } : undefined }
    );
    return unwrap(data);
  },
  verifyVnpayReturn: async (
    params: Record<string, string>
  ): Promise<VnpayVerifyReturnResponse> => {
    const { data } = await api.get<
      VnpayVerifyReturnResponse | { data?: VnpayVerifyReturnResponse }
    >(API_ENDPOINTS.PAYMENTS.VNPAY_VERIFY_RETURN, { params });
    return unwrap(data);
  },
};

export const ordersApi = orderService;
