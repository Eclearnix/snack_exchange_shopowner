import api from './api';

export const getOwnerProducts = (params = {}) => {
  const query = { includeInactive: 'true', ...params };
  Object.keys(query).forEach((key) => {
    if (query[key] === '' || query[key] === undefined || query[key] === null) {
      delete query[key];
    }
  });
  return api.get('/products', { params: query });
};

export const createOwnerProduct = (payload) => api.post('/owner/products', payload);

export const updateOwnerProduct = (id, payload) => api.patch(`/owner/products/${id}`, payload);

export const deactivateOwnerProduct = (id) => api.delete(`/owner/products/${id}`);

export const deleteOwnerProductPermanently = (id) =>
  api.delete(`/owner/products/${id}`, { params: { permanent: 'true' } });

export const uploadOwnerProductImage = (payload) =>
  api.post('/owner/products/upload-image', payload);
