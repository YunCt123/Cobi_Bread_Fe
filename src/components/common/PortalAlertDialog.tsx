'use client';

import React, { useRef } from 'react';
import { Loader2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/utils/cn';

export interface PortalAlertDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isPending?: boolean;
  variant?: 'danger' | 'warning' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Clean shadcn-aligned AlertDialog for destructive/confirm actions across the 4 portal roles.
 * - Cannot be dismissed by clicking the backdrop (Radix AlertDialog behavior).
 * - Automatically focuses the Cancel button on open to prevent accidental Enter submits.
 * - Flat white surface with clean typography and semantic action color.
 */
export function PortalAlertDialog({
  open,
  title,
  subtitle,
  description,
  confirmLabel,
  cancelLabel,
  isPending = false,
  variant = 'danger',
  onConfirm,
  onCancel,
}: PortalAlertDialogProps) {
  const { locale } = useTranslation();
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  const resolvedConfirm = confirmLabel || (locale === 'en' ? 'Confirm' : 'Xác nhận');
  const resolvedCancel = cancelLabel || (locale === 'en' ? 'Cancel' : 'Hủy');

  const actionClasses =
    variant === 'danger'
      ? 'bg-red-600 hover:bg-red-700 focus-visible:ring-red-500/40'
      : variant === 'warning'
      ? 'bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-500/40'
      : 'bg-[#F37021] hover:bg-[#D95D14] focus-visible:ring-[#F37021]/40';

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !isPending) onCancel();
      }}
    >
      <AlertDialogContent
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          cancelRef.current?.focus();
        }}
        onEscapeKeyDown={(e) => {
          if (isPending) e.preventDefault();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {subtitle && (
            <p className="text-xs font-mono font-semibold text-stone-500 truncate">
              {subtitle}
            </p>
          )}
          <AlertDialogDescription className={description ? undefined : 'sr-only'}>
            {description || title}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel
            ref={cancelRef}
            disabled={isPending}
            onClick={(e) => {
              e.preventDefault();
              if (!isPending) onCancel();
            }}
          >
            {resolvedCancel}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(e) => {
              e.preventDefault();
              if (!isPending) onConfirm();
            }}
            className={cn(actionClasses)}
          >
            {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{resolvedConfirm}</span>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
