import axios from 'axios';
import {
  isLocalBackendUrl,
  isLocalBrowserHost,
  resolveApiBaseUrl,
} from '../utils/backendUrl';

export const TOKEN_STORAGE_KEY = 'snack_exchange_owner_token';
export const ALLOWED_OWNER_ROLES = ['owner', 'admin'];

const API_BASE_URL = resolveApiBaseUrl();

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Unwrap backend `{ success, message, data }` envelope and normalize errors
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    let message =
      error.response?.data?.message ||
      error.message ||
      'Unable to reach the Snack Exchange API server';

    if (error.code === 'ECONNABORTED' || (!error.response && error.message === 'Network Error')) {
      if (!isLocalBrowserHost() && isLocalBackendUrl(API_BASE_URL)) {
        message =
          'Deployed app is still pointing to localhost. Add VITE_API_URL in Vercel Environment Variables and redeploy.';
      } else if (error.code === 'ECONNABORTED') {
        message =
          'Request timed out. The API server may be waking up or unreachable — please try again in a few seconds.';
      }
    }

    if (error.response?.status === 401 && typeof window !== 'undefined') {
      const reqUrl = String(error.config?.url || '');
      const hasToken = Boolean(localStorage.getItem(TOKEN_STORAGE_KEY));
      const isPublicAuthAttempt =
        reqUrl.includes('/auth/login') ||
        reqUrl.includes('/auth/google') ||
        reqUrl.includes('/auth/password') ||
        reqUrl.includes('/auth/register-owner') ||
        reqUrl.includes('/auth/accept-owner-invite');
      if (hasToken && !isPublicAuthAttempt) {
        window.dispatchEvent(new Event('snack-exchange:unauthorized'));
      }
    }

    const normalizedError = new Error(message);
    normalizedError.status = error.response?.status;
    normalizedError.errors = error.response?.data?.errors || null;
    return Promise.reject(normalizedError);
  }
);

export default api;
