'use client';

import React, { type ReactNode } from 'react';
import { Edit3, Trash2, Lock, Unlock, Power } from 'lucide-react';
import { useTranslation } from '@/hooks/useTranslation';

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

  return (
    <div className="inline-flex items-center justify-end gap-1.5">
      {extraActions}

      {onEdit && (
        <button
          type="button"
          disabled={disabled}
          onClick={onEdit}
          title={editTitle || (locale === 'en' ? 'Edit' : 'Chỉnh sửa')}
          className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-bold text-stone-700 transition-colors hover:border-[#F37021] hover:bg-orange-50/60 hover:text-[#F37021] disabled:opacity-50 cursor-pointer"
        >
          <Edit3 className="h-3.5 w-3.5" />
          {editLabel && <span>{editLabel}</span>}
        </button>
      )}

      {onToggleStatus && (
        <button
          type="button"
          disabled={disabled}
          onClick={onToggleStatus}
          title={
            isActive
              ? activeToggleLabel || (locale === 'en' ? 'Disable / Lock' : 'Khóa / Tạm ngưng')
              : inactiveToggleLabel || (locale === 'en' ? 'Enable / Unlock' : 'Mở khóa / Kích hoạt')
          }
          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer ${
            isActive
              ? 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
          }`}
        >
          {toggleMode === 'power' ? (
            <Power className="h-3.5 w-3.5" />
          ) : isActive ? (
            <Lock className="h-3.5 w-3.5" />
          ) : (
            <Unlock className="h-3.5 w-3.5" />
          )}
          {(activeToggleLabel || inactiveToggleLabel) && (
            <span>{isActive ? activeToggleLabel : inactiveToggleLabel}</span>
          )}
        </button>
      )}

      {onDelete && (
        <button
          type="button"
          disabled={disabled}
          onClick={onDelete}
          title={deleteTitle || (locale === 'en' ? 'Delete' : 'Xóa')}
          className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-bold text-stone-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {deleteLabel && <span>{deleteLabel}</span>}
        </button>
      )}
    </div>
  );
}
