import { useEffect } from 'react';
import { useSocket } from './useSocket';

/**
 * Poll periodically when Socket.IO is offline, unless live analytics are stopped by the owner.
 */
export const useFallbackPoll = (callback, intervalMs = 4000) => {
  const { connected: socketConnected, liveAnalyticsStopped } = useSocket();
  const effectiveInterval = Math.min(intervalMs, 5000);

  useEffect(() => {
    if (socketConnected || liveAnalyticsStopped) return undefined;
    const timer = setInterval(() => {
      callback();
    }, effectiveInterval);
    return () => clearInterval(timer);
  }, [callback, effectiveInterval, socketConnected, liveAnalyticsStopped]);
};
