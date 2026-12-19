'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth.store';
import { useMounted } from '@/hooks/useMounted';
import { CHANGE_PASSWORD_PATH } from '@/utils/roleRouting';

/**
 * Global client-side enforcement: whenever an authenticated user has
 * `mustChangePassword === true`, block navigation to any route other than
 * `/change-password` until they update their temporary password (or sign out).
 */
export function PasswordChangeGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const mounted = useMounted();
  const { user, accessToken, isHydrated } = useAuthStore();

  const shouldBlock = Boolean(
    mounted &&
      isHydrated &&
      accessToken &&
      user?.mustChangePassword &&
      pathname !== CHANGE_PASSWORD_PATH
  );

  useEffect(() => {
    if (shouldBlock) {
      router.replace(CHANGE_PASSWORD_PATH);
    }
  }, [shouldBlock, router]);

  if (shouldBlock) {
    return null;
  }

  return <>{children}</>;
}

export default PasswordChangeGuard;
