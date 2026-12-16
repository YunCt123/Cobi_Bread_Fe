'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useMounted } from '@/hooks/useMounted';
import {
  SCROLL_LOCK_ALLOW_ATTR,
  useLockBodyScroll,
} from '@/hooks/useLockBodyScroll';

interface DialogContextValue {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const DialogContext = createContext<DialogContextValue | null>(null);

function useDialogContext() {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('Dialog components must be used within a <Dialog>');
  }
  return ctx;
}

export interface DialogProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

export function Dialog({
  open,
  defaultOpen = false,
  onOpenChange,
  children,
}: DialogProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = open !== undefined ? open : internalOpen;

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (open === undefined) {
        setInternalOpen(next);
      }
      onOpenChange?.(next);
    },
    [open, onOpenChange]
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleOpenChange(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleOpenChange]);

  return (
    <DialogContext.Provider value={{ open: isOpen, onOpenChange: handleOpenChange }}>
      {children}
    </DialogContext.Provider>
  );
}

export function DialogTrigger({
  children,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { onOpenChange } = useDialogContext();
  return (
    <button
      type="button"
      onClick={(e) => {
        onClick?.(e);
        onOpenChange(true);
      }}
      {...props}
    >
      {children}
    </button>
  );
}

export function DialogPortal({ children }: { children: ReactNode }) {
  const mounted = useMounted();
  if (!mounted || typeof document === 'undefined') {
    return null;
  }
  return createPortal(children, document.body);
}

export function DialogOverlay({
  className,
  onClick,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  const { onOpenChange } = useDialogContext();
  return (
    <div
      aria-hidden="true"
      onClick={(e) => {
        onClick?.(e);
        onOpenChange(false);
      }}
      className={cn(
        'fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-150',
        className
      )}
      {...props}
    />
  );
}

export interface DialogContentProps extends HTMLAttributes<HTMLDivElement> {
  hideCloseButton?: boolean;
  children: ReactNode;
}

export function DialogContent({
  className,
  hideCloseButton = false,
  children,
  ...props
}: DialogContentProps) {
  const { open, onOpenChange } = useDialogContext();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useLockBodyScroll(open, dialogRef);

  if (!open) return null;

  return (
    <DialogPortal>
      <DialogOverlay />
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain pointer-events-none">
        <div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          {...{ [SCROLL_LOCK_ALLOW_ATTR]: 'true' }}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            'pointer-events-auto relative z-[60] w-full max-w-lg max-h-[90dvh] rounded-3xl border border-black/10 bg-white p-6 shadow-2xl overscroll-contain outline-none animate-in fade-in zoom-in-95 duration-150',
            className
          )}
          {...props}
        >
          {children}
          {!hideCloseButton && (
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close modal"
              className="absolute right-5 top-5 rounded-xl p-1.5 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>
    </DialogPortal>
  );
}

export function DialogHeader({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col space-y-1.5 border-b border-stone-100 pb-3.5 pr-8', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function DialogFooter({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse sm:flex-row sm:justify-end gap-2 border-t border-stone-100 pt-4',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function DialogTitle({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('text-base sm:text-lg font-bold text-[#231812] flex items-center gap-2', className)}
      {...props}
    >
      {children}
    </h3>
  );
}

export function DialogDescription({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn('text-xs text-stone-500', className)} {...props}>
      {children}
    </p>
  );
}

export function DialogClose({
  children,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { onOpenChange } = useDialogContext();
  return (
    <button
      type="button"
      onClick={(e) => {
        onClick?.(e);
        onOpenChange(false);
      }}
      {...props}
    >
      {children}
    </button>
  );
}
