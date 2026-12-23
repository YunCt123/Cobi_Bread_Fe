const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Computes the next element index to focus when wrapping Tab / Shift+Tab inside a dialog.
 * Returns null when the browser's default tab order should proceed unchanged.
 */
export function getNextFocusTrapIndex(
  activeIndex: number,
  total: number,
  shiftKey: boolean
): number | null {
  if (total <= 0) return null;
  if (activeIndex < 0) return shiftKey ? total - 1 : 0;
  if (!shiftKey && activeIndex === total - 1) return 0;
  if (shiftKey && activeIndex === 0) return total - 1;
  return null;
}

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

/**
 * Captures the element focused when a controlled dialog/sheet mounts and restores focus
 * back to it on close if no custom handler prevented default.
 */
export function trapTabKey(container: HTMLElement, e: KeyboardEvent): void {
  if (e.key !== 'Tab') return;
  const focusables = getFocusableElements(container);
  if (focusables.length === 0) {
    e.preventDefault();
    container.focus();
    return;
  }
  const activeIndex = focusables.indexOf(document.activeElement as HTMLElement);
  const nextIndex = getNextFocusTrapIndex(activeIndex, focusables.length, e.shiftKey);
  if (nextIndex !== null) {
    e.preventDefault();
    focusables[nextIndex]?.focus();
  }
}
