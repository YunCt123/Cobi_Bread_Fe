import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import type {
  Branch,
  BranchRegion,
  CreateBranchInput,
  QueryBranchesParams,
  UpdateBranchInput,
} from '@/types/branch';

type RawRegionEntry =
  | string
  | {
      region?: string;
      name?: string;
      city?: string;
      regionEn?: string | null;
      nameEn?: string | null;
      cityEn?: string | null;
      branchCount?: number;
      count?: number;
      branches?: Branch[];
    };

function normalizeRegions(raw: unknown): BranchRegion[] {
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { data?: unknown[] }).data)
    ? ((raw as { data: unknown[] }).data)
    : raw && typeof raw === 'object' && Array.isArray((raw as { regions?: unknown[] }).regions)
    ? ((raw as { regions: unknown[] }).regions)
    : [];

  const result: BranchRegion[] = [];
  const seen = new Set<string>();

  for (const entry of list as RawRegionEntry[]) {
    if (typeof entry === 'string') {
      const region = entry.trim();
      if (region && !seen.has(region.toLowerCase())) {
        seen.add(region.toLowerCase());
        result.push({ region, regionEn: region });
      }
      continue;
    }

    if (entry && typeof entry === 'object') {
      const region = (entry.region || entry.name || entry.city || '').trim();
      if (!region || seen.has(region.toLowerCase())) continue;
      seen.add(region.toLowerCase());
      result.push({
        region,
        regionEn: entry.regionEn ?? entry.nameEn ?? entry.cityEn ?? region,
        branchCount:
          typeof entry.branchCount === 'number'
            ? entry.branchCount
            : typeof entry.count === 'number'
            ? entry.count
            : Array.isArray(entry.branches)
            ? entry.branches.length
            : undefined,
        branches: Array.isArray(entry.branches) ? entry.branches : undefined,
      });
    }
  }

  return result;
}

export const branchService = {
  getRegions: async (lang?: string): Promise<BranchRegion[]> => {
    const { data } = await api.get<unknown>(API_ENDPOINTS.BRANCHES.REGIONS, {
      params: lang ? { lang } : undefined,
    });
    return normalizeRegions(data);
  },

  getAll: async (
    langOrParams?: string | QueryBranchesParams,
    includeInactive?: boolean
  ): Promise<Branch[]> => {
    const params: Record<string, string | number> = {};
    if (typeof langOrParams === 'string') {
      if (langOrParams) params.lang = langOrParams;
      if (includeInactive) params.includeInactive = 'true';
    } else if (langOrParams && typeof langOrParams === 'object') {
      if (langOrParams.lang) params.lang = langOrParams.lang;
      if (langOrParams.region) params.region = langOrParams.region;
      if (typeof langOrParams.lat === 'number') params.lat = langOrParams.lat;
      if (typeof langOrParams.lng === 'number') params.lng = langOrParams.lng;
      if (langOrParams.includeInactive) params.includeInactive = 'true';
    }

    const { data } = await api.get<Branch[] | { data?: Branch[] }>(
      API_ENDPOINTS.BRANCHES.BASE,
      { params: Object.keys(params).length > 0 ? params : undefined }
    );
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.data)) return data.data;
    return [];
  },

  getBranches: async (
    langOrParams?: string | QueryBranchesParams,
    includeInactive?: boolean
  ): Promise<Branch[]> => {
    return branchService.getAll(langOrParams, includeInactive);
  },

  getBranchById: async (id: string, lang?: string): Promise<Branch> => {
    try {
      const { data } = await api.get<Branch>(API_ENDPOINTS.BRANCHES.BY_ID(id), {
        params: lang ? { lang } : undefined,
      });
      if (data && data.id) return data;
    } catch {
      // Fallback to list lookup
    }
    const list = await branchService.getAll(lang, true);
    const found = list.find((b) => b.id === id);
    if (!found) throw new Error('Branch not found');
    return found;
  },

  create: async (payload: CreateBranchInput): Promise<Branch> => {
    const { data } = await api.post<Branch>(API_ENDPOINTS.BRANCHES.BASE, payload);
    return data;
  },

  update: async (id: string, payload: UpdateBranchInput): Promise<Branch> => {
    const { data } = await api.patch<Branch>(API_ENDPOINTS.BRANCHES.BY_ID(id), payload);
    return data;
  },

  toggleActive: async (id: string, isActive?: boolean): Promise<Branch> => {
    try {
      const { data } = await api.patch<Branch>(API_ENDPOINTS.BRANCHES.STATUS(id), { isActive });
      return data;
    } catch {
      const { data } = await api.patch<Branch>(API_ENDPOINTS.BRANCHES.BY_ID(id), { isActive });
      return data;
    }
  },

  delete: async (id: string): Promise<{ message: string }> => {
    const { data } = await api.delete<{ message: string }>(API_ENDPOINTS.BRANCHES.BY_ID(id));
    return data;
  },
};

export const branchesApi = branchService;
