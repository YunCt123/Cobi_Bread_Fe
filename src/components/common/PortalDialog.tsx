'use client';

import React, { type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import {
  PortalDialogRoot,
  PortalDialogContent,
  PortalDialogHeader,
  PortalDialogTitle,
  PortalDialogDescription,
  PortalDialogFooter,
} from '@/components/ui/portal-dialog';
import { Separator } from '@/components/ui/separator';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/utils/cn';

export interface PortalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
  children: ReactNode;
  footer?: ReactNode;
  onCancel?: () => void;
  cancelLabel?: string;
  submitLabel?: string;
  onSubmit?: () => void;
  formId?: string;
  isPending?: boolean;
  submitVariant?: 'primary' | 'danger';
}

const MAX_WIDTH_CLASSES: Record<NonNullable<PortalDialogProps['maxWidth']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
};

/**
 * Clean shadcn-aligned Dialog for the 4 portal roles (Admin, Manager, Staff POS, B2B).
 * Flat white surface, hairline Separator, single primary accent CTA, zero decorative icon tint.
 * Retail storefront modals remain on the untouched legacy `PortalModal` / `ui/dialog.tsx`.
 */
export function PortalDialog({
  open,
  onOpenChange,
  title,
  description,
  maxWidth = 'lg',
  children,
  footer,
  onCancel,
  cancelLabel,
  submitLabel,
  onSubmit,
  formId,
  isPending = false,
  submitVariant = 'primary',
}: PortalDialogProps) {
  const { locale } = useTranslation();

  const resolvedCancel = cancelLabel || (locale === 'en' ? 'Cancel' : 'Hủy');
  const resolvedSubmit = submitLabel || (locale === 'en' ? 'Save' : 'Lưu');

  const handleClose = () => {
    if (isPending) return;
    onCancel?.();
    onOpenChange(false);
  };

  const hasDefaultFooter = Boolean(onSubmit || formId);
  const showFooter = footer !== undefined ? Boolean(footer) : hasDefaultFooter;

  const submitClasses =
    submitVariant === 'danger'
      ? 'bg-red-600 hover:bg-red-700 focus-visible:ring-red-500/40'
      : 'bg-[#F37021] hover:bg-[#D95D14] focus-visible:ring-[#F37021]/40';

  return (
    <PortalDialogRoot
      open={open}
      onOpenChange={(next) => {
        if (!next && isPending) return;
        if (!next) onCancel?.();
        onOpenChange(next);
      }}
    >
      <PortalDialogContent
        className={cn(MAX_WIDTH_CLASSES[maxWidth])}
        aria-describedby={description ? undefined : undefined}
      >
        <PortalDialogHeader>
          <PortalDialogTitle>{title}</PortalDialogTitle>
          {description ? (
            <PortalDialogDescription>{description}</PortalDialogDescription>
          ) : (
            <PortalDialogDescription className="sr-only">{title}</PortalDialogDescription>
          )}
        </PortalDialogHeader>

        <Separator />

        <div className="portal-thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          {children}
        </div>

        {showFooter && (
          <>
            <Separator />
            <PortalDialogFooter className="bg-white shrink-0">
              {footer !== undefined ? (
                footer
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={isPending}
                    className="inline-flex h-9 items-center justify-center rounded-xl border border-stone-200 bg-white px-4 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400/50 disabled:opacity-50 cursor-pointer"
                  >
                    {resolvedCancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (formId) {
                        const f = document.getElementById(formId) as HTMLFormElement | null;
                        if (f) f.requestSubmit();
                      } else {
                        onSubmit?.();
                      }
                    }}
                    disabled={isPending}
                    className={cn(
                      'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:opacity-55 cursor-pointer',
                      submitClasses
                    )}
                  >
                    {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{resolvedSubmit}</span>
                  </button>
                </>
              )}
            </PortalDialogFooter>
          </>
        )}
      </PortalDialogContent>
    </PortalDialogRoot>
  );
}
