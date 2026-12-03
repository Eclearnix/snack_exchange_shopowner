import api from './api';

export const getShopSettings = () => api.get('/settings');

export const updateShopSettings = (payload) => api.patch('/settings', payload);
