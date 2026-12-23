import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import type { User } from '@/types/user';

export interface ManagerStaffMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ManagerStaffListResponse {
  data: User[];
  meta: ManagerStaffMeta;
}

export interface CreateManagerStaffPayload {
  fullName: string;
  email: string;
  phone?: string | null;
  password: string;
}

export interface UpdateManagerStaffPayload {
  fullName?: string;
  phone?: string | null;
}

export interface ResetManagerStaffPasswordResponse {
  temporaryPassword: string;
  mustChangePassword: boolean;
  tempPasswordExpiresAt: string;
}

export const managerStaffService = {
  list: async (params?: {
    search?: string;
    isActive?: boolean;
    page?: number;
    limit?: number;
  }): Promise<ManagerStaffListResponse> => {
    const cleanParams = params
      ? Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
        )
      : undefined;
    const { data } = await api.get<ManagerStaffListResponse>(
      API_ENDPOINTS.MANAGER_STAFF.BASE,
      { params: cleanParams && Object.keys(cleanParams).length > 0 ? cleanParams : undefined }
    );
    return data;
  },

  create: async (payload: CreateManagerStaffPayload): Promise<User> => {
    const body: CreateManagerStaffPayload = {
      fullName: payload.fullName.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone?.trim() ? payload.phone.trim() : null,
      password: payload.password,
    };
    const { data } = await api.post<User>(API_ENDPOINTS.MANAGER_STAFF.BASE, body);
    return data;
  },

  update: async (id: string, payload: UpdateManagerStaffPayload): Promise<User> => {
    const body: UpdateManagerStaffPayload = {
      ...(payload.fullName !== undefined && { fullName: payload.fullName.trim() }),
      ...(payload.phone !== undefined && {
        phone: payload.phone?.trim() ? payload.phone.trim() : null,
      }),
    };
    const { data } = await api.patch<User>(API_ENDPOINTS.MANAGER_STAFF.BY_ID(id), body);
    return data;
  },

  updateStatus: async (id: string, isActive: boolean): Promise<User> => {
    const { data } = await api.patch<User>(API_ENDPOINTS.MANAGER_STAFF.STATUS(id), {
      isActive,
    });
    return data;
  },

  resetPassword: async (id: string): Promise<ResetManagerStaffPasswordResponse> => {
    const { data } = await api.post<ResetManagerStaffPasswordResponse>(
      API_ENDPOINTS.MANAGER_STAFF.RESET_PASSWORD(id)
    );
    return data;
  },
};

export const managerStaffApi = managerStaffService;
