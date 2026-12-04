import api from './api';

export const getOwnerAnalytics = () => api.get('/analytics/owner');

export const resetDayAnalytics = (payload = {}) => api.post('/analytics/reset-day', payload);
