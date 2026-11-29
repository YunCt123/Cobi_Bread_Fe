'use client';

import { AlertTriangle, Loader2 } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { useTranslation } from '@/hooks/useTranslation';

export interface ConfirmDialogProps {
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

export function ConfirmDialog({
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
}: ConfirmDialogProps) {
  const { locale } = useTranslation();

  const resolvedConfirm = confirmLabel || (locale === 'en' ? 'Confirm' : 'Xác nhận');
  const resolvedCancel = cancelLabel || (locale === 'en' ? 'Cancel' : 'Hủy');

  const btnColors =
    variant === 'danger'
      ? 'bg-red-600 hover:bg-red-700 text-white'
      : variant === 'warning'
      ? 'bg-amber-600 hover:bg-amber-700 text-white'
      : 'bg-[#F37021] hover:bg-[#D95D14] text-white';

  const iconBoxColors =
    variant === 'danger'
      ? 'bg-red-100 text-red-600'
      : variant === 'warning'
      ? 'bg-amber-100 text-amber-600'
      : 'bg-orange-100 text-[#F37021]';

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent className="max-w-md space-y-4">
        <div className="flex items-center gap-3 pr-6">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${iconBoxColors}`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#231812]">{title}</h3>
            {subtitle && <p className="text-xs text-stone-500 truncate">{subtitle}</p>}
          </div>
        </div>

        {description && (
          <p className="text-xs sm:text-sm leading-relaxed text-stone-600">{description}</p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="h-9 rounded-xl border border-stone-200 bg-white px-4 text-xs font-bold text-stone-600 hover:bg-stone-100 cursor-pointer"
          >
            {resolvedCancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className={`h-9 rounded-xl px-4 text-xs font-bold transition inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer ${btnColors}`}
          >
            {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{resolvedConfirm}</span>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
