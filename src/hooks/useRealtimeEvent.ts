'use client';

import { useEffect, useRef } from 'react';
import {
  subscribeSocketEvents,
  type RealtimeEventName,
} from '@/lib/realtimeHelpers';
import { useRealtimeContext } from '@/providers/RealtimeProvider';

export interface UseRealtimeEventOptions {
  debounceMs?: number;
  enabled?: boolean;
}

export function useRealtimeEvent<T = unknown>(
  eventName: RealtimeEventName | RealtimeEventName[],
  handler: (payload: T, event: string) => void,
  options: UseRealtimeEventOptions = {}
): void {
  const { socket } = useRealtimeContext();
  const { debounceMs = 200, enabled = true } = options;

  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  const eventKey = Array.isArray(eventName) ? eventName.join('|') : eventName;

  useEffect(() => {
    if (!enabled || !socket || !eventKey) return;
    const events = eventKey.split('|').filter(Boolean);
    return subscribeSocketEvents<T>(
      socket,
      events,
      (payload, ev) => {
        handlerRef.current(payload, ev);
      },
      debounceMs
    );
  }, [socket, eventKey, debounceMs, enabled]);
}

export default useRealtimeEvent;
