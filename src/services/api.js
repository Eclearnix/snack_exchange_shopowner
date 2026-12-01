import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'snack_exchange_owner_token';
export const ALLOWED_OWNER_ROLES = ['owner', 'admin'];

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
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

    if (error.code === 'ECONNABORTED') {
      message =
        'Request timed out. Verify the Snack Exchange API server is running and reachable.';
    }

    const normalizedError = new Error(message);
    normalizedError.status = error.response?.status;
    normalizedError.errors = error.response?.data?.errors || null;
    return Promise.reject(normalizedError);
  }
);

export default api;
