import api from './api';

export const getShopSettings = () => api.get('/settings');

export const updateShopSettings = (payload) => api.patch('/settings', payload);

export const updateCounterAccessPin = (pin) => api.put('/settings/counter-pin', { pin });

export const updatePrinterTemplate = (payload) => api.put('/settings/printer-template', payload);

export const updateMenuCardTimings = (menuCardDurationMin) =>
  api.patch('/settings/menu-card-timings', { menuCardDurationMin });

export const updateAdvertisements = (payload) => api.put('/settings/advertisements', payload);
