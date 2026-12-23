export const REALTIME_EVENTS = {
  INVENTORY_UPDATED: 'inventory:updated',
  PRODUCT_UPDATED: 'product:updated',
  CATEGORY_UPDATED: 'category:updated',
  BRANCH_UPDATED: 'branch:updated',
  ORDER_CREATED: 'order:created',
  ORDER_UPDATED: 'order:updated',
  PAYMENT_STATUS: 'payment:status',
  B2B_CREATED: 'b2b:created',
  B2B_UPDATED: 'b2b:updated',
  BRANCH_SUBSCRIBE: 'branch:subscribe',
  BRANCH_UNSUBSCRIBE: 'branch:unsubscribe',
  ORDER_SUBSCRIBE: 'order:subscribe',
  ORDER_UNSUBSCRIBE: 'order:unsubscribe',
} as const;

export type RealtimeEventName =
  | (typeof REALTIME_EVENTS)[keyof typeof REALTIME_EVENTS]
  | (string & {});

export interface SocketLike {
  on: (event: string, listener: (payload: unknown) => void) => unknown;
  off: (event: string, listener: (payload: unknown) => void) => unknown;
}

export function createDebouncedEventHandler<T = unknown>(
  handler: (payload: T) => void,
  debounceMs = 200
) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastPayload: T | undefined;

  const trigger = (payload: T) => {
    lastPayload = payload;
    if (debounceMs <= 0) {
      handler(payload);
      return;
    }
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      handler(lastPayload as T);
    }, debounceMs);
  };

  const cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return { trigger, cancel };
}

export function subscribeSocketEvents<T = unknown>(
  socket: SocketLike | null | undefined,
  eventNames: string | string[],
  handler: (payload: T, eventName: string) => void,
  debounceMs = 200
): () => void {
  if (!socket) {
    return () => {};
  }

  const list = Array.isArray(eventNames) ? eventNames : [eventNames];
  if (list.length === 0) {
    return () => {};
  }

  const bound: Array<{ event: string; fn: (payload: unknown) => void; cancel: () => void }> = [];

  for (const event of list) {
    const debounced = createDebouncedEventHandler<unknown>((payload) => {
      handler(payload as T, event);
    }, debounceMs);

    const listener = (payload: unknown) => {
      debounced.trigger(payload);
    };

    socket.on(event, listener);
    bound.push({ event, fn: listener, cancel: debounced.cancel });
  }

  return () => {
    for (const item of bound) {
      item.cancel();
      socket.off(item.event, item.fn);
    }
  };
}
