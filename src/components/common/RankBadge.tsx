'use client';

import React from 'react';
import { Crown, Medal } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface RankBadgeProps {
  /** 1-based ranking position */
  rank: number;
  className?: string;
}

/**
 * Clean ranking indicator with zero circle, box, or black pill:
 * - #1: gold crown above number 1
 * - #2: silver medal icon + 2
 * - #3: bronze medal icon + 3
 * - #4+: muted warm-brown number only
 */
export function RankBadge({ rank, className }: RankBadgeProps) {
  if (rank === 1) {
    return (
      <span
        className={cn(
          'inline-flex flex-col items-center justify-center leading-none min-w-6 shrink-0',
          className
        )}
        aria-label="#1"
      >
        <Crown
          className="h-3.5 w-3.5 text-amber-500 fill-amber-400/30 mb-0.5"
          strokeWidth={2.2}
          aria-hidden="true"
        />
        <span className="text-xs font-semibold tabular-nums text-amber-700">1</span>
      </span>
    );
  }

  if (rank === 2) {
    return (
      <span
        className={cn(
          'inline-flex flex-col items-center justify-center leading-none min-w-6 shrink-0',
          className
        )}
        aria-label="#2"
      >
        <Medal
          className="h-3.5 w-3.5 text-slate-400 mb-0.5"
          strokeWidth={2.1}
          aria-hidden="true"
        />
        <span className="text-xs font-semibold tabular-nums text-slate-600">2</span>
      </span>
    );
  }

  if (rank === 3) {
    return (
      <span
        className={cn(
          'inline-flex flex-col items-center justify-center leading-none min-w-6 shrink-0',
          className
        )}
        aria-label="#3"
      >
        <Medal
          className="h-3.5 w-3.5 text-amber-700 mb-0.5"
          strokeWidth={2.1}
          aria-hidden="true"
        />
        <span className="text-xs font-semibold tabular-nums text-amber-800">3</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center min-w-6 shrink-0 text-xs font-medium tabular-nums text-[#8B6F5E]',
        className
      )}
      aria-label={`#${rank}`}
    >
      {rank}
    </span>
  );
}
