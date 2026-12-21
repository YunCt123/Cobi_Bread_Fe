'use client';

import { useEffect } from 'react';
import { useGlobalLoadingStore } from '@/stores/globalLoading.store';

/**
 * Synchronizes a mutation's `isPending` boolean with the global blocking loading overlay.
 * Uses reference counting and cleans up on unmount so overlays never get stuck.
 */
export function useTrackGlobalLoading(isPending: boolean, message?: string) {
  useEffect(() => {
    if (!isPending) return;
    const { beginLoading, endLoading } = useGlobalLoadingStore.getState();
    beginLoading(message);
    return () => {
      endLoading();
    };
  }, [isPending, message]);
}
