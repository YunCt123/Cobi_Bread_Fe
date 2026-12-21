import { useEffect, useState } from 'react';

/** Unified search debounce delay across Storefront and all Portal roles (ms). */
export const SEARCH_DEBOUNCE_MS = 400;

/**
 * Debounces a rapidly changing value.
 * When `value` is cleared to an empty string (`''`), the empty string is returned
 * immediately so lists reset without waiting for the debounce timer.
 */
export function useDebounce<T>(value: T, delay = SEARCH_DEBOUNCE_MS): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    if (typeof value === 'string' && value.length === 0) {
      return;
    }
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  if (typeof value === 'string' && value.length === 0) {
    return value;
  }

  return debouncedValue;
}
