import api from './api';

export const getSePosCatalog = () => api.get('/owner/pos/catalog');

export const checkoutSePos = (payload) => api.post('/owner/pos/checkout', payload);

export const getSePosBills = (limit = 30) =>
  api.get('/owner/pos/bills', { params: { limit } });

export const voidSePosBill = (orderId, reason = 'Voided at SE POS') =>
  api.post(`/owner/pos/bills/${orderId}/void`, { reason });

export const migrateExistingSodas = () =>
  api.post('/owner/pos/categorize-existing-sodas');

export const removeLegacySodas = () =>
  api.post('/owner/pos/remove-legacy-sodas');

export const getPosIngredientsOverview = () => api.get('/owner/local-inventory');

export const createPosIngredient = (payload) =>
  api.post('/owner/local-inventory/ingredients', payload);

export const updatePosIngredient = (ingredientId, payload) =>
  api.patch(`/owner/local-inventory/ingredients/${ingredientId}`, payload);

export const deletePosIngredient = (ingredientId) =>
  api.delete(`/owner/local-inventory/ingredients/${ingredientId}`);

export const savePosProductRecipe = (productId, payload) =>
  api.put(`/owner/local-inventory/products/${productId}/recipe`, payload);

export const getPurchaseCosts = () => api.get('/owner/local-inventory/purchase-costs');

export const deletePurchaseCost = (entryId) =>
  api.delete(`/owner/local-inventory/purchase-costs/${entryId}`);

export const clearPurchaseCosts = () => api.delete('/owner/local-inventory/purchase-costs');
