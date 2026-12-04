import { useEffect } from 'react';
import { useSocket } from './useSocket';

/**
 * Poll periodically when Socket.IO is offline, unless live analytics are stopped by the owner.
 */
export const useFallbackPoll = (callback, intervalMs = 4000, { pollWhilePaused = false } = {}) => {
  const { connected: socketConnected, liveAnalyticsStopped } = useSocket();
  const effectiveInterval = Math.min(intervalMs, 5000);

  useEffect(() => {
    if (socketConnected) return undefined;
    if (liveAnalyticsStopped && !pollWhilePaused) return undefined;
    const timer = setInterval(() => {
      callback();
    }, effectiveInterval);
    return () => clearInterval(timer);
  }, [callback, effectiveInterval, socketConnected, liveAnalyticsStopped, pollWhilePaused]);
};
