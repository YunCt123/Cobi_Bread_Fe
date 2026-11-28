'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { analyticsService } from '@/services/analyticsService';
import { useTranslation } from '@/hooks/useTranslation';

const SESSION_STORAGE_KEY = 'cobi_visit_session_id';

function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof window.crypto?.randomUUID === 'function'
        ? window.crypto.randomUUID()
        : `cobi-sess-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `cobi-sess-${Date.now()}`;
  }
}

export function TrafficTracker() {
  const pathname = usePathname();
  const { locale } = useTranslation();
  const lastTrackedPathRef = useRef<string>('');

  useEffect(() => {
    if (!pathname || lastTrackedPathRef.current === pathname) return;
    lastTrackedPathRef.current = pathname;

    const sessionId = getOrCreateSessionId();
    if (!sessionId) return;

    void analyticsService.trackVisit({
      path: pathname,
      sessionId,
      referrer: typeof document !== 'undefined' ? document.referrer || undefined : undefined,
      locale,
    });
  }, [pathname, locale]);

  return null;
}

export default TrafficTracker;
