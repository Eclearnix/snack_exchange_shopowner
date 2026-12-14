const store = new Map();

export const getPageCache = (key) => store.get(key)?.data ?? null;

export const setPageCache = (key, data) => {
  store.set(key, { data, updatedAt: Date.now() });
};

export const clearPageCache = (key) => {
  if (key) store.delete(key);
  else store.clear();
};
