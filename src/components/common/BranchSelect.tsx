'use client';

import React from 'react';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import type { Branch } from '@/types';
import { useTranslation, getLocalizedBranchName } from '@/i18n';
import { cn } from '@/utils/cn';

export interface BranchSelectProps {
  value: string;
  onValueChange: (branchId: string) => void;
  branches: Branch[];
  /** Label of an extra "all" option (value = allValue). Omit to hide it. */
  allLabel?: string;
  allValue?: string;
  placeholder?: string;
  showCity?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
}

export function BranchSelect({
  value,
  onValueChange,
  branches,
  allLabel,
  allValue = 'ALL',
  placeholder,
  showCity = false,
  disabled = false,
  ariaLabel,
  className,
  triggerClassName,
}: BranchSelectProps) {
  const { locale } = useTranslation();

  return (
    <div className={cn('w-full', className)}>
      <Select value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger aria-label={ariaLabel || 'Select branch'} className={triggerClassName}>
          <SelectValue
            placeholder={
              placeholder || (locale === 'en' ? '-- Select branch --' : '-- Chọn chi nhánh --')
            }
          />
        </SelectTrigger>
        <SelectContent>
          {allLabel && <SelectItem value={allValue}>{allLabel}</SelectItem>}
          {branches.map((b) => (
            <SelectItem key={b.id} value={b.id}>
              {getLocalizedBranchName(b, locale)}
              {showCity && b.city ? ` (${b.city})` : ''}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
