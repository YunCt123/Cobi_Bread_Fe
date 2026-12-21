import { create } from 'zustand';

interface GlobalLoadingState {
  pendingCount: number;
  message: string | null;
  beginLoading: (message?: string) => void;
  endLoading: () => void;
  resetLoading: () => void;
}

export const useGlobalLoadingStore = create<GlobalLoadingState>((set) => ({
  pendingCount: 0,
  message: null,
  beginLoading: (message) =>
    set((state) => ({
      pendingCount: state.pendingCount + 1,
      message: message ?? state.message,
    })),
  endLoading: () =>
    set((state) => {
      const nextCount = Math.max(0, state.pendingCount - 1);
      return {
        pendingCount: nextCount,
        message: nextCount === 0 ? null : state.message,
      };
    }),
  resetLoading: () => set({ pendingCount: 0, message: null }),
}));

/**
 * Wrap any async mutation function so the full-screen blocking loading overlay
 * stays visible until the promise settles (never leaks on thrown errors).
 */
export async function withGlobalLoading<T>(
  fn: () => Promise<T>,
  message?: string
): Promise<T> {
  const { beginLoading, endLoading } = useGlobalLoadingStore.getState();
  beginLoading(message);
  try {
    return await fn();
  } finally {
    endLoading();
  }
}
