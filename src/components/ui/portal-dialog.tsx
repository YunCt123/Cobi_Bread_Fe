'use client';

import React, {
  useEffect,
  useRef,
  type ComponentPropsWithRef,
  type HTMLAttributes,
} from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { SCROLL_LOCK_ALLOW_ATTR } from '@/hooks/useLockBodyScroll';

export const PortalDialogRoot = DialogPrimitive.Root;
export const PortalDialogTrigger = DialogPrimitive.Trigger;
export const PortalDialogPortal = DialogPrimitive.Portal;
export const PortalDialogClose = DialogPrimitive.Close;

export function PortalDialogOverlay({
  className,
  ...props
}: ComponentPropsWithRef<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      className={cn(
        'fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] transition-opacity duration-150 motion-reduce:transition-none',
        className
      )}
      {...props}
    />
  );
}

export interface PortalDialogContentProps
  extends ComponentPropsWithRef<typeof DialogPrimitive.Content> {
  hideCloseButton?: boolean;
}

export function PortalDialogContent({
  className,
  hideCloseButton = false,
  onCloseAutoFocus,
  children,
  ...props
}: PortalDialogContentProps) {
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
    <PortalDialogPortal>
      <PortalDialogOverlay />
      <DialogPrimitive.Content
        {...{ [SCROLL_LOCK_ALLOW_ATTR]: 'true' }}
        onCloseAutoFocus={handleCloseAutoFocus}
        className={cn(
          'portal-surface fixed left-1/2 top-1/2 z-[60] flex w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)] max-w-lg max-h-[90dvh] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white text-[#231812] shadow-2xl outline-none overscroll-contain transition-opacity duration-150 motion-reduce:transition-none',
          className
        )}
        {...props}
      >
        {children}
        {!hideCloseButton && (
          <DialogPrimitive.Close
            aria-label="Close dialog"
            className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F37021]/40 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </PortalDialogPortal>
  );
}

export function PortalDialogHeader({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col space-y-1 px-6 pt-5 pb-4 pr-12 text-left', className)}
      {...props}
    />
  );
}

export function PortalDialogFooter({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 px-6 py-4',
        className
      )}
      {...props}
    />
  );
}

export function PortalDialogTitle({
  className,
  ...props
}: ComponentPropsWithRef<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn('text-base sm:text-lg font-semibold tracking-tight text-[#231812]', className)}
      {...props}
    />
  );
}

export function PortalDialogDescription({
  className,
  ...props
}: ComponentPropsWithRef<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn('text-xs sm:text-sm text-stone-500 leading-relaxed', className)}
      {...props}
    />
  );
}
