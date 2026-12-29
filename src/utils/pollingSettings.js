const POLL_ENABLED_KEY = 'se_owner_poll_enabled';
const POLL_INTERVAL_KEY = 'se_owner_poll_interval_ms';
export const DEFAULT_POLL_INTERVAL_MS = 20000;
export const POLL_SETTINGS_EVENT = 'se:polling-settings-changed';

export const POLL_INTERVAL_OPTIONS = [
  { ms: 5000, label: '5s (Fast)' },
  { ms: 15000, label: '15s' },
  { ms: 20000, label: '20s (Balanced)' },
  { ms: 30000, label: '30s (Eco)' },
  { ms: 60000, label: '60s (Low Data)' },
];

export const getPollingSettings = () => {
  try {
    const rawEnabled = localStorage.getItem(POLL_ENABLED_KEY);
    const rawInterval = Number(localStorage.getItem(POLL_INTERVAL_KEY));
    const enabled = rawEnabled === null ? true : rawEnabled === 'true';
    const intervalMs =
      Number.isFinite(rawInterval) && rawInterval >= 4000 ? rawInterval : DEFAULT_POLL_INTERVAL_MS;
    return { enabled, intervalMs };
  } catch {
    return { enabled: true, intervalMs: DEFAULT_POLL_INTERVAL_MS };
  }
};

export const savePollingSettings = ({ enabled, intervalMs }) => {
  try {
    if (typeof enabled === 'boolean') {
      localStorage.setItem(POLL_ENABLED_KEY, String(enabled));
    }
    if (Number.isFinite(Number(intervalMs)) && Number(intervalMs) >= 4000) {
      localStorage.setItem(POLL_INTERVAL_KEY, String(Math.round(Number(intervalMs))));
    }
    window.dispatchEvent(new Event(POLL_SETTINGS_EVENT));
  } catch {
    // ignore storage errors
  }
};
