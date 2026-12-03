import { useCallback, useEffect, useState } from 'react';

const TV_THEME_STORAGE_KEY = 'snack_exchange_tv_display_mode_v1';
const TV_THEME_EVENT = 'snack_exchange_tv_display_mode_changed';

export const readTvDisplayMode = () => {
  try {
    if (typeof window === 'undefined') return 'night';
    const stored = window.localStorage.getItem(TV_THEME_STORAGE_KEY);
    return stored === 'day' ? 'day' : 'night';
  } catch {
    return 'night';
  }
};

export const writeTvDisplayMode = (mode) => {
  const next = mode === 'day' ? 'day' : 'night';
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TV_THEME_STORAGE_KEY, next);
      window.dispatchEvent(new CustomEvent(TV_THEME_EVENT, { detail: next }));
    }
  } catch {
    // Ignore storage errors
  }
  return next;
};

export function useTvDisplayMode() {
  const [tvMode, setTvModeState] = useState(() => readTvDisplayMode());

  useEffect(() => {
    const onCustom = (e) => {
      if (e.detail === 'day' || e.detail === 'night') {
        setTvModeState(e.detail);
      }
    };
    const onStorage = (e) => {
      if (e.key === TV_THEME_STORAGE_KEY) {
        setTvModeState(e.newValue === 'day' ? 'day' : 'night');
      }
    };
    window.addEventListener(TV_THEME_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(TV_THEME_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setTvMode = useCallback((nextMode) => {
    const normalized = writeTvDisplayMode(nextMode);
    setTvModeState(normalized);
    return normalized;
  }, []);

  const toggleTvMode = useCallback(() => {
    const next = readTvDisplayMode() === 'day' ? 'night' : 'day';
    return setTvMode(next);
  }, [setTvMode]);

  return {
    tvMode,
    isDayMode: tvMode === 'day',
    setTvMode,
    toggleTvMode,
  };
}
