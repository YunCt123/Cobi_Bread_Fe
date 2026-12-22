'use client';

import React, { type ReactNode } from 'react';
import { Edit3, Trash2, Lock, Unlock, Power } from 'lucide-react';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/utils/cn';

export type IconActionTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

const TONE_CLASSES: Record<IconActionTone, string> = {
  neutral:
    'border-transparent bg-transparent text-[#7C6A5E] hover:bg-stone-100 hover:text-[#231812] focus-visible:bg-stone-100 focus-visible:text-[#231812] focus-visible:ring-[#F37021]/35',
  primary:
    'border-transparent bg-transparent text-[#7C6A5E] hover:bg-orange-50 hover:text-[#C2410C] focus-visible:bg-orange-50 focus-visible:text-[#C2410C] focus-visible:ring-[#F37021]/35',
  success:
    'border-transparent bg-transparent text-[#7C6A5E] hover:bg-emerald-50 hover:text-emerald-700 focus-visible:bg-emerald-50 focus-visible:text-emerald-700 focus-visible:ring-emerald-500/35',
  warning:
    'border-transparent bg-transparent text-[#7C6A5E] hover:bg-amber-50 hover:text-amber-800 focus-visible:bg-amber-50 focus-visible:text-amber-800 focus-visible:ring-amber-500/35',
  danger:
    'border-transparent bg-transparent text-[#7C6A5E] hover:bg-red-50 hover:text-red-600 focus-visible:bg-red-50 focus-visible:text-red-600 focus-visible:ring-red-500/35',
};

export interface IconActionButtonProps {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  tone?: IconActionTone;
  disabled?: boolean;
  className?: string;
}

export function IconActionButton({
  icon,
  label,
  onClick,
  tone = 'neutral',
  disabled = false,
  className,
}: IconActionButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-40 cursor-pointer',
        TONE_CLASSES[tone],
        className
      )}
    >
      {icon}
    </button>
  );
}

export interface ActionButtonsProps {
  onEdit?: () => void;
  editLabel?: string;
  editTitle?: string;
  onDelete?: () => void;
  deleteLabel?: string;
  deleteTitle?: string;
  onToggleStatus?: () => void;
  isActive?: boolean;
  toggleMode?: 'lock' | 'power';
  activeToggleLabel?: string;
  inactiveToggleLabel?: string;
  extraActions?: ReactNode;
  disabled?: boolean;
}

/**
 * Icon-first row action group with semantic color coding, tooltips, and aria-labels.
 */
export function ActionButtons({
  onEdit,
  editLabel,
  editTitle,
  onDelete,
  deleteLabel,
  deleteTitle,
  onToggleStatus,
  isActive = true,
  toggleMode = 'lock',
  activeToggleLabel,
  inactiveToggleLabel,
  extraActions,
  disabled = false,
}: ActionButtonsProps) {
  const { locale } = useTranslation();

  const resolvedEditTitle = editTitle || editLabel || (locale === 'en' ? 'Edit' : 'Chỉnh sửa');
  const resolvedToggleTitle = isActive
    ? activeToggleLabel || (locale === 'en' ? 'Lock / Disable' : 'Khóa / Tạm ngưng')
    : inactiveToggleLabel || (locale === 'en' ? 'Unlock / Enable' : 'Mở khóa / Kích hoạt');
  const resolvedDeleteTitle = deleteTitle || deleteLabel || (locale === 'en' ? 'Delete' : 'Xóa');

  return (
    <div className="inline-flex items-center justify-end gap-1.5">
      {extraActions}

      {onEdit && (
        <IconActionButton
          icon={<Edit3 className="h-3.5 w-3.5" />}
          label={resolvedEditTitle}
          onClick={onEdit}
          tone="neutral"
          disabled={disabled}
        />
      )}

      {onToggleStatus && (
        <IconActionButton
          icon={
            toggleMode === 'power' ? (
              <Power className="h-3.5 w-3.5" />
            ) : isActive ? (
              <Lock className="h-3.5 w-3.5" />
            ) : (
              <Unlock className="h-3.5 w-3.5" />
            )
          }
          label={resolvedToggleTitle}
          onClick={onToggleStatus}
          tone={isActive ? 'warning' : 'success'}
          disabled={disabled}
        />
      )}

      {onDelete && (
        <IconActionButton
          icon={<Trash2 className="h-3.5 w-3.5" />}
          label={resolvedDeleteTitle}
          onClick={onDelete}
          tone="danger"
          disabled={disabled}
        />
      )}
    </div>
  );
}
