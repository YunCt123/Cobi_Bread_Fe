'use client';

import React, { type ReactNode } from 'react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@/components/ui/sheet';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/utils/cn';

export interface PortalSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  headerExtra?: ReactNode;
  side?: 'right' | 'left' | 'bottom';
  maxWidth?: 'md' | 'lg' | 'xl' | '2xl';
  children: ReactNode;
  footer?: ReactNode;
  isPending?: boolean;
}

const MAX_WIDTH_CLASSES: Record<NonNullable<PortalSheetProps['maxWidth']>, string> = {
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
};

/**
 * Right slide-over detail Sheet aligned with the reference Admin Order Detail drawer:
 * Fixed clean header -> Scrollable body separated by whitespace & Separator -> Pinned footer.
 */
export function PortalSheet({
  open,
  onOpenChange,
  title,
  description,
  headerExtra,
  side = 'right',
  maxWidth = 'xl',
  children,
  footer,
  isPending = false,
}: PortalSheetProps) {
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && isPending) return;
        onOpenChange(next);
      }}
    >
      <SheetContent
        side={side}
        className={cn(side === 'bottom' ? 'max-w-none' : MAX_WIDTH_CLASSES[maxWidth])}
      >
        <SheetHeader className="bg-white">
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle>{title}</SheetTitle>
            {headerExtra}
          </div>
          <SheetDescription className={description ? undefined : 'sr-only'}>
            {description || title}
          </SheetDescription>
        </SheetHeader>

        <Separator />

        <div className="portal-thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          {children}
        </div>

        {footer && (
          <>
            <Separator />
            <SheetFooter className="bg-white sm:justify-between">{footer}</SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
