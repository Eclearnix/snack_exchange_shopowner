const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i;

export const isLocalBrowserHost = () =>
  typeof window !== 'undefined' &&
  /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname || '');

export const isLocalBackendUrl = (url = '') => LOCAL_ORIGIN_RE.test(String(url).trim());

/**
 * Resolve the configured API base URL (e.g. https://api.example.com/api).
 */
export const resolveApiBaseUrl = () =>
  (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').trim().replace(/\/+$/, '');

/**
 * Resolve the backend HTTP/Socket origin without letting a committed localhost
 * VITE_SOCKET_URL override a deployed VITE_API_URL in production.
 */
export const resolveBackendOrigin = () => {
  const socketUrl = (import.meta.env.VITE_SOCKET_URL || '').trim().replace(/\/+$/, '');
  const apiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  const localBrowser = isLocalBrowserHost();

  if (socketUrl && (localBrowser || !isLocalBackendUrl(socketUrl) || !apiUrl || isLocalBackendUrl(apiUrl))) {
    return socketUrl;
  }

  if (apiUrl.startsWith('http://') || apiUrl.startsWith('https://')) {
    return apiUrl.replace(/\/api\/?$/, '');
  }

  return 'http://localhost:5000';
};

/**
 * Vercel serverless deployments do not run persistent Socket.IO servers,
 * and remote browsers cannot connect to localhost sockets.
 */
export const shouldConnectSocket = (origin = resolveBackendOrigin()) => {
  if (!origin) return false;
  if (!isLocalBrowserHost() && isLocalBackendUrl(origin)) return false;
  try {
    const parsed = new URL(
      origin,
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5000'
    );
    if (/\.vercel\.app$/i.test(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
};
