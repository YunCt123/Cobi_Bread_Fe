export interface ScrollLockableElement {
  style: {
    overflow: string;
    overflowY: string;
    paddingRight: string;
  };
  clientWidth?: number;
  offsetWidth?: number;
}

export interface ScrollLockEnvironment {
  getWindowWidth: () => number;
  getHtmlElement: () => ScrollLockableElement | null;
  getBodyElement: () => ScrollLockableElement | null;
  getExtraScrollTargets: () => ScrollLockableElement[];
  getComputedPaddingRight: (el: ScrollLockableElement) => number;
}

interface SavedElementStyles {
  el: ScrollLockableElement;
  overflow: string;
  overflowY: string;
  paddingRight: string;
}

const SCROLL_KEYS = new Set([
  ' ',
  'Spacebar',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  'ArrowUp',
  'ArrowDown',
]);

export function isScrollKey(key: string): boolean {
  return SCROLL_KEYS.has(key);
}

export function shouldBlockKeydownScroll(params: {
  key: string;
  isEditableTarget: boolean;
  isInsideAllowedScrollArea: boolean;
}): boolean {
  if (!isScrollKey(params.key)) {
    return false;
  }
  if (params.isEditableTarget) {
    return false;
  }
  return !params.isInsideAllowedScrollArea;
}

export function createScrollLockManager(env: ScrollLockEnvironment) {
  let lockCount = 0;
  let savedEntries: SavedElementStyles[] = [];

  const saveAndLock = (el: ScrollLockableElement, scrollbarCompensationPx: number) => {
    savedEntries.push({
      el,
      overflow: el.style.overflow,
      overflowY: el.style.overflowY,
      paddingRight: el.style.paddingRight,
    });

    if (scrollbarCompensationPx > 0) {
      const basePaddingRight = env.getComputedPaddingRight(el);
      el.style.paddingRight = `${basePaddingRight + scrollbarCompensationPx}px`;
    }

    el.style.overflow = 'hidden';
  };

  return {
    lock() {
      lockCount += 1;
      if (lockCount > 1) {
        return;
      }

      savedEntries = [];
      const htmlEl = env.getHtmlElement();
      const bodyEl = env.getBodyElement();
      const seen = new Set<ScrollLockableElement>();

      const windowWidth = env.getWindowWidth();
      const viewportScrollbarWidth =
        htmlEl && typeof htmlEl.clientWidth === 'number'
          ? Math.max(0, windowWidth - htmlEl.clientWidth)
          : 0;

      if (htmlEl) {
        seen.add(htmlEl);
        saveAndLock(htmlEl, 0);
      }

      if (bodyEl && !seen.has(bodyEl)) {
        seen.add(bodyEl);
        saveAndLock(bodyEl, viewportScrollbarWidth);
      }

      for (const target of env.getExtraScrollTargets()) {
        if (!target || seen.has(target)) continue;
        seen.add(target);
        const targetScrollbarWidth =
          typeof target.offsetWidth === 'number' && typeof target.clientWidth === 'number'
            ? Math.max(0, target.offsetWidth - target.clientWidth)
            : 0;
        saveAndLock(target, targetScrollbarWidth);
      }
    },

    unlock() {
      if (lockCount <= 0) {
        return;
      }
      lockCount -= 1;
      if (lockCount > 0) {
        return;
      }

      for (const entry of savedEntries) {
        entry.el.style.overflow = entry.overflow;
        entry.el.style.overflowY = entry.overflowY;
        entry.el.style.paddingRight = entry.paddingRight;
      }
      savedEntries = [];
    },

    getLockCount() {
      return lockCount;
    },
  };
}
