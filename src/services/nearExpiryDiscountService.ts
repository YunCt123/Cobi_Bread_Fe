import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import type {
  NearExpiryDiscountConfig,
  PutNearExpiryDiscountConfigInput,
} from '@/types/nearExpiry';

export const nearExpiryDiscountService = {
  getBranchConfig: async (branchId: string): Promise<NearExpiryDiscountConfig> => {
    const { data } = await api.get<NearExpiryDiscountConfig>(
      API_ENDPOINTS.BRANCHES.NEAR_EXPIRY_DISCOUNT(branchId)
    );
    return data;
  },

  replaceBranchConfig: async (
    branchId: string,
    payload: PutNearExpiryDiscountConfigInput
  ): Promise<NearExpiryDiscountConfig> => {
    const { data } = await api.put<NearExpiryDiscountConfig>(
      API_ENDPOINTS.BRANCHES.NEAR_EXPIRY_DISCOUNT(branchId),
      payload
    );
    return data;
  },
};

export const nearExpiryDiscountApi = nearExpiryDiscountService;
