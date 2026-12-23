'use client';

import React, { type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/utils/cn';

export interface PortalModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  icon?: ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
  children: ReactNode;
  footer?: ReactNode;
  onCancel?: () => void;
  cancelLabel?: string;
  submitLabel?: string;
  onSubmit?: () => void;
  formId?: string;
  isPending?: boolean;
}

const MAX_WIDTH_CLASSES: Record<NonNullable<PortalModalProps['maxWidth']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
};

export function PortalModal({
  open,
  onOpenChange,
  title,
  description,
  icon,
  maxWidth = 'lg',
  children,
  footer,
  onCancel,
  cancelLabel,
  submitLabel,
  onSubmit,
  formId,
  isPending = false,
}: PortalModalProps) {
  const { locale } = useTranslation();

  const resolvedCancel = cancelLabel || (locale === 'en' ? 'Cancel' : 'Hủy');
  const resolvedSubmit = submitLabel || (locale === 'en' ? 'Save Changes' : 'Lưu thay đổi');

  const handleClose = () => {
    onCancel?.();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'max-h-[88dvh] min-w-[35%] flex flex-col p-0 overflow-hidden overscroll-contain',
          MAX_WIDTH_CLASSES[maxWidth]
        )}
      >
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-stone-100 bg-[#FAF8F5] shrink-0">
          <DialogTitle>
            {icon && (
              <span className="w-8 h-8 rounded-xl bg-orange-100 text-[#F37021] flex items-center justify-center shrink-0">
                {icon}
              </span>
            )}
            <span>{title}</span>
          </DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          {children}
        </div>

        {footer !== undefined ? (
          footer && (
            <DialogFooter className="px-6 py-4 bg-[#FAF8F5] shrink-0">{footer}</DialogFooter>
          )
        ) : onSubmit || formId ? (
          <DialogFooter className="px-6 py-4 bg-[#FAF8F5] shrink-0">
            <button
              type="button"
              onClick={handleClose}
              disabled={isPending}
              className="h-10 px-4 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-600 hover:bg-stone-100 transition-colors cursor-pointer"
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
              className="h-10 px-5 rounded-xl bg-[#F37021] hover:bg-[#D95D14] text-white text-xs font-bold shadow-md shadow-[#F37021]/20 transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-55 cursor-pointer"
            >
              {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{resolvedSubmit}</span>
            </button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
