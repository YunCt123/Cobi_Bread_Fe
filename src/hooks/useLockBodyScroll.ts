'use client';

import { useEffect, type RefObject } from 'react';
import {
  createScrollLockManager,
  shouldBlockKeydownScroll,
} from '@/utils/scrollLock';

export const SCROLL_LOCK_ALLOW_ATTR = 'data-scroll-lock-allow';
export const SCROLL_LOCK_TARGET_ATTR = 'data-scroll-lock-target';

const domScrollLockManager = createScrollLockManager({
  getWindowWidth: () => (typeof window !== 'undefined' ? window.innerWidth : 0),
  getHtmlElement: () =>
    typeof document !== 'undefined' ? document.documentElement : null,
  getBodyElement: () => (typeof document !== 'undefined' ? document.body : null),
  getExtraScrollTargets: () => {
    if (typeof document === 'undefined') return [];
    return Array.from(
      document.querySelectorAll<HTMLElement>(`[${SCROLL_LOCK_TARGET_ATTR}]`)
    );
  },
  getComputedPaddingRight: (el) => {
    if (typeof window === 'undefined' || !(el instanceof HTMLElement)) {
      return 0;
    }
    const parsed = parseFloat(window.getComputedStyle(el).paddingRight || '0');
    return Number.isFinite(parsed) ? parsed : 0;
  },
});

let listenerRefCount = 0;
let lastTouchY: number | null = null;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

function findScrollableWithinAllowed(
  startTarget: EventTarget | null,
  deltaY: number,
  deltaX = 0
): boolean {
  if (!(startTarget instanceof Element)) return false;

  const allowedRoot = startTarget.closest(`[${SCROLL_LOCK_ALLOW_ATTR}]`);
  if (!allowedRoot) return false;

  let current: Element | null = startTarget;
  while (current) {
    if (current instanceof HTMLElement) {
      const style = window.getComputedStyle(current);
      const canScrollY =
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        current.scrollHeight > current.clientHeight + 1;
      const canScrollX =
        (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
        current.scrollWidth > current.clientWidth + 1;

      if (canScrollY && deltaY !== 0) {
        const atTop = current.scrollTop <= 0;
        const atBottom =
          current.scrollTop + current.clientHeight >= current.scrollHeight - 1;
        if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom)) {
          return true;
        }
      }

      if (canScrollX && deltaX !== 0) {
        const atLeft = current.scrollLeft <= 0;
        const atRight =
          current.scrollLeft + current.clientWidth >= current.scrollWidth - 1;
        if ((deltaX < 0 && !atLeft) || (deltaX > 0 && !atRight)) {
          return true;
        }
      }
    }

    if (current === allowedRoot) break;
    current = current.parentElement;
  }

  return false;
}

function handleWheel(e: WheelEvent) {
  if (e.ctrlKey) return; // Allow browser pinch/ctrl zoom
  if (!findScrollableWithinAllowed(e.target, e.deltaY, e.deltaX)) {
    e.preventDefault();
  }
}

function handleTouchStart(e: TouchEvent) {
  if (e.touches.length === 1) {
    lastTouchY = e.touches[0].clientY;
  }
}

function handleTouchMove(e: TouchEvent) {
  if (e.touches.length !== 1) return;
  const currentY = e.touches[0].clientY;
  const deltaY = lastTouchY !== null ? lastTouchY - currentY : 0;
  lastTouchY = currentY;

  if (!findScrollableWithinAllowed(e.target, deltaY, 0)) {
    e.preventDefault();
  }
}

function handleTouchEnd() {
  lastTouchY = null;
}

function handleKeyDown(e: KeyboardEvent) {
  const target = e.target;
  const isInsideAllowed =
    target instanceof Element &&
    Boolean(target.closest(`[${SCROLL_LOCK_ALLOW_ATTR}]`));

  if (
    shouldBlockKeydownScroll({
      key: e.key,
      isEditableTarget: isEditableElement(target),
      isInsideAllowedScrollArea: isInsideAllowed,
    })
  ) {
    e.preventDefault();
  }
}

function attachGlobalScrollGuards() {
  listenerRefCount += 1;
  if (listenerRefCount > 1 || typeof window === 'undefined') return;

  window.addEventListener('wheel', handleWheel, { passive: false, capture: true });
  window.addEventListener('touchstart', handleTouchStart, {
    passive: true,
    capture: true,
  });
  window.addEventListener('touchmove', handleTouchMove, {
    passive: false,
    capture: true,
  });
  window.addEventListener('touchend', handleTouchEnd, {
    passive: true,
    capture: true,
  });
  document.addEventListener('keydown', handleKeyDown, { capture: true });
}

function detachGlobalScrollGuards() {
  if (listenerRefCount <= 0) return;
  listenerRefCount -= 1;
  if (listenerRefCount > 0 || typeof window === 'undefined') return;

  window.removeEventListener('wheel', handleWheel, { capture: true });
  window.removeEventListener('touchstart', handleTouchStart, { capture: true });
  window.removeEventListener('touchmove', handleTouchMove, { capture: true });
  window.removeEventListener('touchend', handleTouchEnd, { capture: true });
  document.removeEventListener('keydown', handleKeyDown, { capture: true });
  lastTouchY = null;
}

/**
 * Locks background scroll across html, body, and portal scroll containers.
 * Safe for nested/overlapping overlays via reference counting, compensates scrollbar width
 * to prevent horizontal layout shift, and blocks wheel/touch/keyboard scroll leakage.
 */
export function useLockBodyScroll(
  active: boolean,
  focusContainerRef?: RefObject<HTMLElement | null>
) {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    domScrollLockManager.lock();
    attachGlobalScrollGuards();

    // Move focus inside overlay so PageDown/Space/Arrows target the modal, not the background
    if (focusContainerRef?.current) {
      const container = focusContainerRef.current;
      if (!container.contains(document.activeElement)) {
        container.focus({ preventScroll: true });
      }
    }

    return () => {
      detachGlobalScrollGuards();
      domScrollLockManager.unlock();
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [active, focusContainerRef]);
}
