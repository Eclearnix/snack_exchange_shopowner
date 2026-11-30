import api from './api';

export const getOwnerOrders = (status = '') => {
  const params = status && status !== 'all' ? { status } : {};
  return api.get('/owner/orders', { params });
};

export const updateOwnerOrderStatus = (id, payload) =>
  api.patch(`/owner/orders/${id}/status`, payload);
