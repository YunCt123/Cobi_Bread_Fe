'use client';

import React from 'react';
import {
  Briefcase,
  Building2,
  ShieldCheck,
  Store,
  User as UserIcon,
} from 'lucide-react';
import type { Role } from '@/types/auth';
import { useTranslation } from '@/i18n';
import { cn } from '@/utils/cn';

export interface RoleBadgeProps {
  role: Role;
  compact?: boolean;
  /** Hide role icon inside portal tables/headers (keeps storefront Header unchanged). */
  hideIcon?: boolean;
  className?: string;
}

const ROLE_STYLES: Record<Role, string> = {
  ADMIN: 'bg-purple-100 text-purple-800 border-purple-200',
  BRANCH_MANAGER: 'bg-blue-100 text-blue-800 border-blue-200',
  STAFF: 'bg-teal-100 text-teal-800 border-teal-200',
  B2B: 'bg-amber-100 text-amber-900 border-amber-300',
  CUSTOMER: 'bg-stone-100 text-stone-700 border-stone-200',
};

export function RoleBadge({
  role,
  compact = false,
  hideIcon = false,
  className,
}: RoleBadgeProps) {
  const { t } = useTranslation();

  const icon = hideIcon
    ? null
    : role === 'ADMIN' ? (
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
      ) : role === 'BRANCH_MANAGER' ? (
        <Building2 className="w-3.5 h-3.5 shrink-0" />
      ) : role === 'STAFF' ? (
        <Store className="w-3.5 h-3.5 shrink-0" />
      ) : role === 'B2B' ? (
        <Briefcase className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <UserIcon className="w-3.5 h-3.5 shrink-0" />
      );

  const label = compact && role === 'B2B' ? t.roles.b2bPartnerBadge : t.roles[role] || role;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border font-bold whitespace-nowrap',
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]',
        ROLE_STYLES[role] || ROLE_STYLES.CUSTOMER,
        className
      )}
    >
      {icon}
      <span>{label}</span>
    </span>
  );
}
