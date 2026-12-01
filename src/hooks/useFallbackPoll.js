import { useEffect } from 'react';
import { useSocket } from './useSocket';

/**
 * Poll periodically when Socket.IO is offline, unless live analytics are stopped by the owner.
 */
export const useFallbackPoll = (callback, intervalMs = 15000) => {
  const { connected: socketConnected, liveAnalyticsStopped } = useSocket();

  useEffect(() => {
    if (socketConnected || liveAnalyticsStopped) return undefined;
    const timer = setInterval(() => {
      callback();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [callback, intervalMs, socketConnected, liveAnalyticsStopped]);
};
