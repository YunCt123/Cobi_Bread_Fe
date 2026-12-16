'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Alias for the VNPAY return URL.
 * Older BE configs point VNPAY_RETURN_URL at /checkout/vnpay-return,
 * while the real result page lives at /payment/vnpay-return.
 * Preserve the full query string (vnp_* params + SecureHash) when redirecting.
 */
export default function CheckoutVnpayReturnAliasPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace(`/payment/vnpay-return${window.location.search}`);
  }, [router]);

  return null;
}
