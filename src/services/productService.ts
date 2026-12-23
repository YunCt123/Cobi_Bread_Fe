import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { sanitizeAvailableQty } from '@/utils/stock';
import type {
  CreateProductInput,
  Product,
  ProductsResponse,
  QueryProductParams,
  UpdateProductInput,
} from '@/types/product';
import type { ProductBranchAvailabilityItem } from '@/types/inventory';

interface RawBranchAvailabilityEntry {
  branchId?: string;
  id?: string;
  branchName?: string;
  name?: string;
  branchNameEn?: string | null;
  nameEn?: string | null;
  address?: string | null;
  addressEn?: string | null;
  city?: string | null;
  cityEn?: string | null;
  region?: string | null;
  regionEn?: string | null;
  phone?: string | null;
  openHours?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  lat?: number | null;
  lng?: number | null;
  distanceKm?: number | null;
  availableQty?: number;
  totalAvailable?: number;
  inTransitQty?: number;
  earliestExpiry?: string | null;
  branch?: {
    id?: string;
    name?: string;
    nameEn?: string | null;
    address?: string | null;
    addressEn?: string | null;
    city?: string | null;
    cityEn?: string | null;
    region?: string | null;
    regionEn?: string | null;
    phone?: string | null;
    openHours?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    lat?: number | null;
    lng?: number | null;
  };
}

function normalizeBranchAvailability(raw: unknown): ProductBranchAvailabilityItem[] {
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : raw &&
      typeof raw === 'object' &&
      Array.isArray((raw as { branches?: unknown[] }).branches)
    ? (raw as { branches: unknown[] }).branches
    : raw && typeof raw === 'object' && Array.isArray((raw as { data?: unknown[] }).data)
    ? (raw as { data: unknown[] }).data
    : [];

  return (list as RawBranchAvailabilityEntry[])
    .map((entry) => {
      const b = entry.branch;
      const branchId = String(entry.branchId || b?.id || entry.id || '').trim();
      if (!branchId) return null;

      const availableQty = sanitizeAvailableQty(
        entry.availableQty ?? entry.totalAvailable ?? 0
      );
      const inTransitQty = sanitizeAvailableQty(entry.inTransitQty ?? 0);

      const item: ProductBranchAvailabilityItem = {
        branchId,
        branchName: entry.branchName || b?.name || entry.name || 'Cobi Bread',
        branchNameEn: entry.branchNameEn ?? b?.nameEn ?? entry.nameEn ?? null,
        address: entry.address ?? b?.address ?? null,
        addressEn: entry.addressEn ?? b?.addressEn ?? null,
        city: entry.city ?? b?.city ?? null,
        cityEn: entry.cityEn ?? b?.cityEn ?? null,
        region: entry.region ?? b?.region ?? entry.city ?? b?.city ?? null,
        regionEn: entry.regionEn ?? b?.regionEn ?? entry.cityEn ?? b?.cityEn ?? null,
        phone: entry.phone ?? b?.phone ?? null,
        openHours: entry.openHours ?? b?.openHours ?? null,
        latitude: entry.latitude ?? entry.lat ?? b?.latitude ?? b?.lat ?? null,
        longitude: entry.longitude ?? entry.lng ?? b?.longitude ?? b?.lng ?? null,
        distanceKm:
          typeof entry.distanceKm === 'number' && Number.isFinite(entry.distanceKm)
            ? entry.distanceKm
            : null,
        availableQty,
        inTransitQty,
        isAvailable: availableQty > 0,
        earliestExpiry: entry.earliestExpiry ?? null,
      };
      return item;
    })
    .filter((x): x is ProductBranchAvailabilityItem => x !== null);
}

export const productService = {
  getAll: async (params?: QueryProductParams): Promise<ProductsResponse> => {
    const { data } = await api.get<ProductsResponse | Product[]>(API_ENDPOINTS.PRODUCTS.BASE, {
      params,
    });
    if (Array.isArray(data)) {
      return {
        data,
        meta: {
          total: data.length,
          page: params?.page || 1,
          limit: params?.limit || data.length || 12,
          totalPages: 1,
        },
      };
    }
    return data;
  },
  getAdminAll: async (params?: QueryProductParams): Promise<ProductsResponse> => {
    const { data } = await api.get<ProductsResponse | Product[]>(API_ENDPOINTS.PRODUCTS.ADMIN, {
      params,
    });
    if (Array.isArray(data)) {
      return {
        data,
        meta: {
          total: data.length,
          page: params?.page || 1,
          limit: params?.limit || data.length || 12,
          totalPages: 1,
        },
      };
    }
    return data;
  },
  getProducts: async (params?: QueryProductParams): Promise<ProductsResponse> => {
    return productService.getAll(params);
  },
  getBySlug: async (
    slug: string,
    lang?: string,
    branchId?: string
  ): Promise<Product> => {
    const params: Record<string, string> = {};
    if (lang) params.lang = lang;
    if (branchId && branchId.trim()) params.branchId = branchId.trim();
    const { data } = await api.get<Product>(API_ENDPOINTS.PRODUCTS.BY_SLUG(slug), {
      params: Object.keys(params).length > 0 ? params : undefined,
    });
    return data;
  },
  getBranchAvailability: async (
    productId: string,
    params?: { region?: string; lat?: number; lng?: number; lang?: string }
  ): Promise<ProductBranchAvailabilityItem[]> => {
    const query: Record<string, string | number> = {};
    if (params?.region) query.region = params.region;
    if (typeof params?.lat === 'number') query.lat = params.lat;
    if (typeof params?.lng === 'number') query.lng = params.lng;
    if (params?.lang) query.lang = params.lang;

    const { data } = await api.get<unknown>(
      API_ENDPOINTS.PRODUCTS.BRANCH_AVAILABILITY(productId),
      { params: Object.keys(query).length > 0 ? query : undefined }
    );
    return normalizeBranchAvailability(data);
  },
  create: async (payload: CreateProductInput): Promise<Product> => {
    const { data } = await api.post<Product>(API_ENDPOINTS.PRODUCTS.BASE, payload);
    return data;
  },
  update: async (id: string, payload: UpdateProductInput): Promise<Product> => {
    const { data } = await api.patch<Product>(API_ENDPOINTS.PRODUCTS.BY_ID(id), payload);
    return data;
  },
  delete: async (id: string): Promise<{ message: string }> => {
    const { data } = await api.delete<{ message: string }>(API_ENDPOINTS.PRODUCTS.BY_ID(id));
    return data;
  },
};

export const productsApi = productService;
