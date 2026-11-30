import api from './api';

export const loginUser = (credentials) => api.post('/auth/login', credentials);

export const registerOwnerAccount = (payload) => api.post('/auth/register-owner', payload);

export const getCurrentUser = () => api.get('/auth/me');

export const updateProfile = (payload) => api.patch('/auth/me', payload);

export const changePassword = (payload) => api.patch('/auth/password', payload);
