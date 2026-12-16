import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { useAuthStore } from '@/stores/auth.store';
import type {
  CreateUserInput,
  Role,
  UpdateProfileInput,
  UpdateUserInput,
  User,
  UserAddress,
} from '@/types/user';
import { normalizeAddresses } from '@/utils/address';

const LOCAL_ADDRESS_PREFIX = 'cobi_user_addresses_';

function readLocalAddresses(userId?: string): UserAddress[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    const raw = localStorage.getItem(`${LOCAL_ADDRESS_PREFIX}${userId}`);
    if (!raw) return [];
    return normalizeAddresses(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeLocalAddresses(userId: string | undefined, addresses: UserAddress[]) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(
      `${LOCAL_ADDRESS_PREFIX}${userId}`,
      JSON.stringify(normalizeAddresses(addresses))
    );
  } catch {
    // ignore storage quota errors
  }
}

function extractUsersList(raw: unknown): User[] {
  if (Array.isArray(raw)) {
    return raw as User[];
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as {
      data?: unknown;
      users?: unknown;
      items?: unknown;
    };
    if (Array.isArray(obj.data)) return obj.data as User[];
    if (Array.isArray(obj.users)) return obj.users as User[];
    if (Array.isArray(obj.items)) return obj.items as User[];
  }
  return [];
}

export interface UsersMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  roleCounts: Record<string, number>;
}

export const userService = {
  getAll: async (params?: {
    role?: string;
    branchId?: string;
    search?: string;
  }): Promise<User[]> => {
    const cleanParams = params
      ? Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''))
      : undefined;
    const { data } = await api.get<unknown>(API_ENDPOINTS.USERS.BASE, {
      params: cleanParams && Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    });
    return extractUsersList(data);
  },

  getAllPaged: async (params: {
    role?: string;
    branchId?: string;
    search?: string;
    page: number;
    limit: number;
  }): Promise<{ data: User[]; meta: UsersMeta }> => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    );
    const { data } = await api.get<{ data: User[]; meta: UsersMeta }>(
      API_ENDPOINTS.USERS.BASE,
      { params: cleanParams }
    );
    return data;
  },

  getMyProfile: async (): Promise<User> => {
    try {
      const { data } = await api.get<User>(API_ENDPOINTS.USERS.ME_PROFILE);
      const localAddrs = readLocalAddresses(data.id);
      const mergedAddresses =
        Array.isArray(data.addresses) && data.addresses.length > 0
          ? normalizeAddresses(data.addresses)
          : localAddrs;
      if (mergedAddresses.length > 0) {
        writeLocalAddresses(data.id, mergedAddresses);
      }
      return {
        ...data,
        addresses: mergedAddresses,
      };
    } catch {
      const { data } = await api.get<User>(API_ENDPOINTS.AUTH.ME);
      const localAddrs = readLocalAddresses(data.id);
      const mergedAddresses =
        Array.isArray(data.addresses) && data.addresses.length > 0
          ? normalizeAddresses(data.addresses)
          : localAddrs;
      return {
        ...data,
        addresses: mergedAddresses,
      };
    }
  },

  updateMyProfile: async (payload: UpdateProfileInput): Promise<User> => {
    const currentUser = useAuthStore.getState().user;
    if (payload.addresses && currentUser?.id) {
      writeLocalAddresses(currentUser.id, payload.addresses);
    }

    try {
      const { data } = await api.patch<User>(API_ENDPOINTS.USERS.ME_PROFILE, payload);
      const resolvedAddresses = payload.addresses
        ? normalizeAddresses(payload.addresses)
        : Array.isArray(data.addresses) && data.addresses.length > 0
        ? normalizeAddresses(data.addresses)
        : readLocalAddresses(data.id);

      if (data.id && resolvedAddresses.length > 0) {
        writeLocalAddresses(data.id, resolvedAddresses);
      }

      const merged: User = {
        ...data,
        fullName: payload.fullName ?? data.fullName,
        phone: payload.phone ?? data.phone,
        addresses: resolvedAddresses,
      };
      useAuthStore.getState().updateUser(merged);
      return merged;
    } catch {
      if (!currentUser) {
        throw new Error('Unauthorized');
      }
      const resolvedAddresses = payload.addresses
        ? normalizeAddresses(payload.addresses)
        : normalizeAddresses(currentUser.addresses ?? readLocalAddresses(currentUser.id));

      writeLocalAddresses(currentUser.id, resolvedAddresses);
      const fallbackUser: User = {
        ...currentUser,
        fullName: payload.fullName ?? currentUser.fullName,
        phone: payload.phone ?? currentUser.phone,
        addresses: resolvedAddresses,
      };
      useAuthStore.getState().updateUser(fallbackUser);
      return fallbackUser;
    }
  },

  create: async (payload: CreateUserInput): Promise<User> => {
    const { data } = await api.post<User>(API_ENDPOINTS.USERS.BASE, payload);
    return data;
  },

  update: async (id: string, payload: UpdateUserInput): Promise<User> => {
    const { data } = await api.patch<User>(API_ENDPOINTS.USERS.BY_ID(id), payload);
    return data;
  },

  updateStatus: async (id: string, isActive: boolean): Promise<User> => {
    const { data } = await api.patch<User>(API_ENDPOINTS.USERS.STATUS(id), { isActive });
    return data;
  },

  toggleActive: async (id: string, isActive: boolean): Promise<User> => {
    return userService.updateStatus(id, isActive);
  },

  assignBranch: async (
    id: string,
    payload: { branchId: string | null; role?: Role; fullName?: string }
  ): Promise<User> => {
    const { data } = await api.patch<User>(API_ENDPOINTS.USERS.BRANCH(id), payload);
    return data;
  },

  delete: async (id: string): Promise<{ message?: string }> => {
    const { data } = await api.delete<{ message?: string }>(API_ENDPOINTS.USERS.BY_ID(id));
    return data;
  },
};

export const usersApi = userService;
