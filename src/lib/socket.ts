import { io, type Socket } from 'socket.io-client';
import { ENV } from '@/config/env';

export {
  REALTIME_EVENTS,
  createDebouncedEventHandler,
  subscribeSocketEvents,
  type RealtimeEventName,
  type SocketLike,
} from './realtimeHelpers';

export function getRealtimeUrl(): string {
  const base = (ENV.API_URL || 'http://localhost:3001').replace(/\/+$/, '');
  return `${base}/realtime`;
}

export function createRealtimeSocket(token?: string | null): Socket {
  return io(getRealtimeUrl(), {
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    auth: token ? { token } : {},
  });
}
