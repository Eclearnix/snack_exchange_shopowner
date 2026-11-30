import api from './api';

export const getOwnerInventory = () => api.get('/owner/inventory');

export const getProductInventory = (productId) => api.get(`/owner/inventory/${productId}`);

export const stockInProduct = (payload) => api.post('/owner/inventory/stock-in', payload);

export const updateProductInventory = (productId, payload) =>
  api.patch(`/owner/inventory/${productId}`, payload);
