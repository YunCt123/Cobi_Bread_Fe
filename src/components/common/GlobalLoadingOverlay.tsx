'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { useGlobalLoadingStore } from '@/stores/globalLoading.store';
import { useMounted } from '@/hooks/useMounted';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Full-screen blocking overlay shown during portal write mutations to prevent double-submits.
 * Non-dismissible by click or Escape; automatically disappears when all pending mutations settle.
 */
export function GlobalLoadingOverlay() {
  const mounted = useMounted();
  const { locale } = useTranslation();
  const pendingCount = useGlobalLoadingStore((s) => s.pendingCount);
  const message = useGlobalLoadingStore((s) => s.message);
  const isVisible = pendingCount > 0;

  useEffect(() => {
    if (!isVisible) return;
    const blockEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', blockEscape, true);
    return () => {
      window.removeEventListener('keydown', blockEscape, true);
    };
  }, [isVisible]);

  if (!mounted || !isVisible) return null;

  const displayMessage =
    message || (locale === 'en' ? 'Processing...' : 'Đang xử lý...');

  return createPortal(
    <div
      role="status"
      aria-live="assertive"
      aria-busy="true"
      aria-label={displayMessage}
      data-testid="global-loading-overlay"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-stone-900/35 backdrop-blur-[1px] pointer-events-auto select-none cursor-wait"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-stone-200/80 bg-white px-7 py-5 shadow-xl">
        <Loader2 className="h-7 w-7 animate-spin text-[#F37021]" aria-hidden="true" />
        <p className="text-sm font-medium text-[#231812] whitespace-nowrap">
          {displayMessage}
        </p>
      </div>
    </div>,
    document.body
  );
}
