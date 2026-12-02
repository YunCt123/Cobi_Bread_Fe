'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { createRealtimeSocket, REALTIME_EVENTS } from '@/lib/socket';
import { useAuthStore } from '@/stores/auth.store';
import { useBranchStore } from '@/stores/branch.store';

export interface RealtimeContextValue {
  socket: Socket | null;
  isConnected: boolean;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  socket: null,
  isConnected: false,
});

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const accessToken = useAuthStore((state) => state.accessToken);
  const selectedBranchId = useBranchStore((state) => state.selectedBranch?.id ?? null);

  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const lastTokenRef = useRef<string | null | undefined>(undefined);
  const subscribedBranchRef = useRef<string | null>(null);

  // Initialize single shared socket connection on mount and reconnect cleanly when JWT changes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const existing = socketRef.current;

    if (!existing) {
      const nextSocket = createRealtimeSocket(accessToken);
      socketRef.current = nextSocket;
      lastTokenRef.current = accessToken;

      const handleConnect = () => {
        setIsConnected(true);
        const currentBranchId = useBranchStore.getState().selectedBranch?.id ?? null;
        if (currentBranchId) {
          nextSocket.emit(REALTIME_EVENTS.BRANCH_SUBSCRIBE, { branchId: currentBranchId });
          subscribedBranchRef.current = currentBranchId;
        }
      };

      const handleDisconnect = () => {
        setIsConnected(false);
      };

      nextSocket.on('connect', handleConnect);
      nextSocket.on('disconnect', handleDisconnect);

      // Expose socket asynchronously to avoid synchronous setState-in-effect lint warnings
      queueMicrotask(() => {
        if (socketRef.current === nextSocket) {
          setSocket(nextSocket);
          if (nextSocket.connected) {
            setIsConnected(true);
          }
        }
      });

      return;
    }

    if (lastTokenRef.current !== accessToken) {
      lastTokenRef.current = accessToken;
      existing.auth = accessToken ? { token: accessToken } : {};
      if (existing.connected) {
        existing.disconnect().connect();
      } else {
        existing.connect();
      }
    }
  }, [accessToken]);

  // Cleanup socket when root provider unmounts
  useEffect(() => {
    return () => {
      const current = socketRef.current;
      if (current) {
        current.removeAllListeners();
        current.disconnect();
        socketRef.current = null;
      }
    };
  }, []);

  // Emit branch:subscribe whenever selectedBranch changes
  useEffect(() => {
    const activeSocket = socketRef.current;
    if (!activeSocket) return;

    const prevBranchId = subscribedBranchRef.current;
    if (prevBranchId && prevBranchId !== selectedBranchId) {
      activeSocket.emit(REALTIME_EVENTS.BRANCH_UNSUBSCRIBE, { branchId: prevBranchId });
    }

    if (selectedBranchId && prevBranchId !== selectedBranchId) {
      activeSocket.emit(REALTIME_EVENTS.BRANCH_SUBSCRIBE, { branchId: selectedBranchId });
      subscribedBranchRef.current = selectedBranchId;
    } else if (!selectedBranchId) {
      subscribedBranchRef.current = null;
    }
  }, [selectedBranchId, isConnected]);

  return (
    <RealtimeContext.Provider value={{ socket, isConnected }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtimeContext(): RealtimeContextValue {
  return useContext(RealtimeContext);
}

export default RealtimeProvider;
