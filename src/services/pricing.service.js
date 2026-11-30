import api from './api';

export const getOwnerPricing = () => api.get('/owner/pricing');

export const updateOwnerPricingConfig = (productId, payload) =>
  api.patch(`/owner/pricing/${productId}`, payload);

export const manualAdjustPrice = (productId, payload) =>
  api.post(`/owner/pricing/${productId}/manual`, payload);

export const evaluateProductPricing = (productId, payload = {}) =>
  api.post(`/owner/pricing/${productId}/evaluate`, payload);

export const triggerPriceBreak = (productId, payload) =>
  api.post(`/owner/price-break/${productId}`, payload);

export const getPriceHistory = (productId, limit = 50) =>
  api.get(`/prices/${productId}/history`, { params: { limit } });

export const getMarketOverview = (limit = 40) =>
  api.get('/prices/overview', { params: { limit } });
