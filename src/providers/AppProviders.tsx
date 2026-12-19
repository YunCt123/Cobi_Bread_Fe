'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { Toaster } from 'sonner';
import { RealtimeProvider } from '@/providers/RealtimeProvider';
import { PasswordChangeGuard } from '@/components/auth/PasswordChangeGuard';

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30 * 1000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <RealtimeProvider>
        <PasswordChangeGuard>{children}</PasswordChangeGuard>
        <Toaster richColors position="bottom-right" closeButton />
      </RealtimeProvider>
    </QueryClientProvider>
  );
}

export default AppProviders;
