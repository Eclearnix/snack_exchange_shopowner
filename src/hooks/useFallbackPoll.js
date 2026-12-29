import { useEffect, useState } from 'react';
import { useSocket } from './useSocket';
import { getPollingSettings, POLL_SETTINGS_EVENT } from '../utils/pollingSettings';

/**
 * Poll periodically when Socket.IO is offline, respecting user Auto-Refresh settings,
 * browser tab visibility, and Live Analytics pause state.
 */
export const useFallbackPoll = (callback, intervalMs = 20000, { pollWhilePaused = false } = {}) => {
  const { connected: socketConnected, liveAnalyticsStopped } = useSocket();
  const [settings, setSettings] = useState(() => getPollingSettings());

  useEffect(() => {
    const onSettingsChanged = () => setSettings(getPollingSettings());
    window.addEventListener(POLL_SETTINGS_EVENT, onSettingsChanged);
    return () => window.removeEventListener(POLL_SETTINGS_EVENT, onSettingsChanged);
  }, []);

  const effectiveInterval = Math.max(intervalMs, settings.intervalMs);

  useEffect(() => {
    if (socketConnected) return undefined;
    if (!settings.enabled) return undefined;
    if (liveAnalyticsStopped && !pollWhilePaused) return undefined;

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      callback();
    }, effectiveInterval);

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        callback();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [callback, effectiveInterval, settings.enabled, socketConnected, liveAnalyticsStopped, pollWhilePaused]);
};
