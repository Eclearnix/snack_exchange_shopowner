import api from './api';

export const loginUser = (credentials) =>
  api.post('/auth/login', { ...credentials, portal: 'owner' });

export const loginWithGoogleToken = (payload) => api.post('/auth/google', payload);

export const registerOwnerAccount = (payload) => api.post('/auth/register-owner', payload);

export const previewOwnerInvite = (token) =>
  api.get(`/auth/owner-invite/${encodeURIComponent(token)}`);

export const acceptOwnerInvite = (payload) => api.post('/auth/accept-owner-invite', payload);

export const getCurrentUser = () => api.get('/auth/me');

export const updateProfile = (payload) => api.patch('/auth/me', payload);

export const changePassword = (payload) => api.patch('/auth/password', payload);
