'use client';

import React, {
  useEffect,
  useRef,
  type ComponentPropsWithRef,
  type HTMLAttributes,
} from 'react';
import * as SheetPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { SCROLL_LOCK_ALLOW_ATTR } from '@/hooks/useLockBodyScroll';

export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetPortal = SheetPrimitive.Portal;
export const SheetClose = SheetPrimitive.Close;

export function SheetOverlay({
  className,
  ...props
}: ComponentPropsWithRef<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      className={cn(
        'fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] transition-opacity duration-200 motion-reduce:transition-none',
        className
      )}
      {...props}
    />
  );
}

export interface SheetContentProps
  extends ComponentPropsWithRef<typeof SheetPrimitive.Content> {
  side?: 'right' | 'left' | 'bottom';
  hideCloseButton?: boolean;
}

export function SheetContent({
  side = 'right',
  hideCloseButton = false,
  onCloseAutoFocus,
  className,
  children,
  ...props
}: SheetContentProps) {
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      openerRef.current = document.activeElement;
    }
  }, []);

  const handleCloseAutoFocus = (event: Event) => {
    onCloseAutoFocus?.(event);
    if (event.defaultPrevented) return;
    const opener = openerRef.current;
    if (opener && opener.isConnected && opener !== document.body) {
      event.preventDefault();
      opener.focus();
    }
  };

  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        {...{ [SCROLL_LOCK_ALLOW_ATTR]: 'true' }}
        onCloseAutoFocus={handleCloseAutoFocus}
        className={cn(
          'portal-surface fixed z-[60] flex flex-col overflow-hidden bg-white text-[#231812] shadow-2xl outline-none overscroll-contain transition-transform duration-200 motion-reduce:transition-none',
          side === 'bottom'
            ? 'inset-x-0 bottom-0 h-auto max-h-[88dvh] w-full max-w-none rounded-t-2xl border-t border-stone-200 pb-[env(safe-area-inset-bottom)]'
            : 'inset-y-0 h-dvh max-h-dvh w-full max-w-xl',
          side === 'right' && 'right-0 border-l border-stone-200',
          side === 'left' && 'left-0 border-r border-stone-200',
          className
        )}
        {...props}
      >
        {children}
        {!hideCloseButton && (
          <SheetPrimitive.Close
            aria-label="Close panel"
            className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F37021]/40 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  );
}

export function SheetHeader({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col space-y-1 px-6 pt-5 pb-4 pr-12 shrink-0 text-left', className)}
      {...props}
    />
  );
}

export function SheetFooter({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 px-6 py-4 shrink-0',
        className
      )}
      {...props}
    />
  );
}

export function SheetTitle({
  className,
  ...props
}: ComponentPropsWithRef<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      className={cn('text-base sm:text-lg font-semibold tracking-tight text-[#231812]', className)}
      {...props}
    />
  );
}

export function SheetDescription({
  className,
  ...props
}: ComponentPropsWithRef<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      className={cn('text-xs text-stone-500 leading-relaxed', className)}
      {...props}
    />
  );
}
