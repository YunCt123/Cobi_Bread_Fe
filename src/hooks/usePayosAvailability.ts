'use client';

import { useQuery } from '@tanstack/react-query';
import { paymentsApi } from '@/services/paymentService';

/**
 * Shared hook checking BE public endpoint `GET /payments/payos/status`.
 * Any network/404/error safely resolves to `payosActive: false`, keeping VietQR fallback enabled.
 */
export function usePayosAvailability() {
  const query = useQuery({
    queryKey: ['payos-status'],
    queryFn: () => paymentsApi.getPayosStatus(),
    staleTime: 60_000,
    retry: false,
  });

  return {
    payosActive: Boolean(query.data?.configured),
    isLoading: query.isLoading,
    reason: query.data?.reason,
  };
}

export default usePayosAvailability;
