import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import type {
  ApproveB2bRfqInput,
  ApproveB2bRfqResponse,
  B2bRfq,
  CreateB2bRfqInput,
  QueryB2bRfqParams,
  UpdateB2bRfqStatusInput,
} from '@/types/b2b';

interface WrappedRfqListResponse {
  data?: B2bRfq[];
  meta?: B2bRfqMeta;
}

export interface B2bRfqMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  statusCounts: Record<string, number>;
}

interface WrappedRfqItemResponse {
  data?: B2bRfq;
}

function unwrapRfqList(payload: B2bRfq[] | WrappedRfqListResponse): B2bRfq[] {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (payload && Array.isArray(payload.data)) {
    return payload.data;
  }
  return [];
}

function unwrapRfqItem(payload: B2bRfq | WrappedRfqItemResponse): B2bRfq {
  if (
    payload &&
    typeof payload === 'object' &&
    'data' in payload &&
    payload.data &&
    typeof payload.data === 'object' &&
    'id' in payload.data
  ) {
    return payload.data;
  }
  return payload as B2bRfq;
}

export const b2bRfqService = {
  create: async (payload: CreateB2bRfqInput): Promise<B2bRfq> => {
    const { data } = await api.post<B2bRfq | WrappedRfqItemResponse>(
      API_ENDPOINTS.B2B_RFQ.BASE,
      payload
    );
    return unwrapRfqItem(data);
  },

  getMyRfqs: async (): Promise<B2bRfq[]> => {
    const { data } = await api.get<B2bRfq[] | WrappedRfqListResponse>(
      API_ENDPOINTS.B2B_RFQ.MY
    );
    return unwrapRfqList(data);
  },

  trackRfq: async (code: string, email: string): Promise<B2bRfq> => {
    const { data } = await api.get<B2bRfq | WrappedRfqItemResponse>(
      API_ENDPOINTS.B2B_RFQ.TRACK,
      {
        params: {
          code: code.trim(),
          email: email.trim(),
        },
      }
    );
    return unwrapRfqItem(data);
  },

  cancelRfq: async (id: string): Promise<B2bRfq> => {
    const { data } = await api.patch<B2bRfq | WrappedRfqItemResponse>(
      API_ENDPOINTS.B2B_RFQ.CANCEL(id)
    );
    return unwrapRfqItem(data);
  },

  getAll: async (params?: QueryB2bRfqParams): Promise<B2bRfq[]> => {
    const { data } = await api.get<B2bRfq[] | WrappedRfqListResponse>(
      API_ENDPOINTS.B2B_RFQ.BASE,
      { params }
    );
    return unwrapRfqList(data);
  },

  getAllPaged: async (params: {
    status?: string;
    search?: string;
    page: number;
    limit: number;
  }): Promise<{ data: B2bRfq[]; meta: B2bRfqMeta }> => {
    const { data } = await api.get<WrappedRfqListResponse>(
      API_ENDPOINTS.B2B_RFQ.BASE,
      { params }
    );
    return {
      data: unwrapRfqList(data),
      meta: data.meta ?? {
        total: unwrapRfqList(data).length,
        page: params.page,
        limit: params.limit,
        totalPages: 1,
        statusCounts: {},
      },
    };
  },

  updateStatus: async (
    id: string,
    payload: UpdateB2bRfqStatusInput
  ): Promise<B2bRfq> => {
    const body: UpdateB2bRfqStatusInput = {
      status: payload.status,
      ...(payload.adminNote !== undefined ? { adminNote: payload.adminNote } : {}),
    };
    const { data } = await api.patch<B2bRfq | WrappedRfqItemResponse>(
      API_ENDPOINTS.B2B_RFQ.STATUS(id),
      body
    );
    return unwrapRfqItem(data);
  },

  approve: async (
    id: string,
    payload?: ApproveB2bRfqInput
  ): Promise<ApproveB2bRfqResponse> => {
    const body: ApproveB2bRfqInput =
      payload?.adminNote !== undefined ? { adminNote: payload.adminNote } : {};
    const { data } = await api.post<ApproveB2bRfqResponse>(
      API_ENDPOINTS.B2B_RFQ.APPROVE(id),
      body
    );
    return data;
  },
};

export const b2bRfqApi = b2bRfqService;
