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
    message || (locale === 'en' ? 'Processing...' : 'Äang xá»­ lÃ½...');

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
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="h-24 w-24 animate-spin text-[#F37021] drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)]" strokeWidth={2.25} aria-hidden="true" />
        <p className="text-base font-semibold text-white whitespace-nowrap drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]">
          {displayMessage}
        </p>
      </div>
    </div>,
    document.body
  );
}
