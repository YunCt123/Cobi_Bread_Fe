import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import type { Category, CreateCategoryInput, UpdateCategoryInput } from '@/types/product';

export const categoryService = {
  getAll: async (lang?: string): Promise<Category[]> => {
    const { data } = await api.get<Category[] | { data?: Category[] }>(
      API_ENDPOINTS.CATEGORIES.BASE,
      {
        params: lang ? { lang } : undefined,
      }
    );
    if (Array.isArray(data)) {
      return data;
    }
    if (data && typeof data === 'object' && Array.isArray(data.data)) {
      return data.data;
    }
    return [];
  },
  getCategories: async (lang?: string): Promise<Category[]> => {
    return categoryService.getAll(lang);
  },
  create: async (payload: CreateCategoryInput): Promise<Category> => {
    const cleanPayload: CreateCategoryInput = {
      name: payload.name,
      ...(payload.nameEn ? { nameEn: payload.nameEn } : {}),
      ...(payload.slug ? { slug: payload.slug } : {}),
      ...(payload.displayOrder !== undefined ? { displayOrder: payload.displayOrder } : {}),
    };
    const { data } = await api.post<Category>(API_ENDPOINTS.CATEGORIES.BASE, cleanPayload);
    return data;
  },
  update: async (id: string, payload: UpdateCategoryInput): Promise<Category> => {
    const cleanPayload: UpdateCategoryInput = {
      ...(payload.name !== undefined ? { name: payload.name } : {}),
      ...(payload.nameEn !== undefined ? { nameEn: payload.nameEn } : {}),
      ...(payload.slug !== undefined ? { slug: payload.slug } : {}),
      ...(payload.displayOrder !== undefined ? { displayOrder: payload.displayOrder } : {}),
    };
    const { data } = await api.patch<Category>(API_ENDPOINTS.CATEGORIES.BY_ID(id), cleanPayload);
    return data;
  },
  delete: async (id: string): Promise<{ message: string }> => {
    const { data } = await api.delete<{ message: string }>(API_ENDPOINTS.CATEGORIES.BY_ID(id));
    return data;
  },
};

export const categoriesApi = categoryService;
