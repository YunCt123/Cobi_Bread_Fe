'use client';

import React, { type ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface AdminListShellProps {
  header: ReactNode;
  alerts?: ReactNode;
  toolbar?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Shared fixed-viewport shell for Admin / Branch Manager list pages.
 * Keeps header, alerts, and filters pinned while allowing only the inner table/list
 * body to scroll and pinning the pagination footer at the bottom of the card.
 */
export function AdminListShell({
  header,
  alerts,
  toolbar,
  children,
  className,
}: AdminListShellProps) {
  return (
    <div
      className={cn(
        'flex flex-1 min-h-0 flex-col gap-3 sm:gap-4 overflow-hidden',
        className
      )}
    >
      <div className="shrink-0">{header}</div>
      {alerts ? <div className="shrink-0">{alerts}</div> : null}
      {toolbar ? <div className="shrink-0">{toolbar}</div> : null}
      <div className="flex flex-1 min-h-0 flex-col">{children}</div>
    </div>
  );
}
