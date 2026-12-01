import { useEffect } from 'react';
import { useSocket } from './useSocket';

/**
 * Poll periodically whenever real-time Socket.IO is unavailable (e.g. serverless deployments).
 */
export const useFallbackPoll = (callback, intervalMs = 15000) => {
  const { connected: socketConnected } = useSocket();

  useEffect(() => {
    if (socketConnected) return undefined;
    const timer = setInterval(() => {
      callback();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [callback, intervalMs, socketConnected]);
};
