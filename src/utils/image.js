const getBackendOrigin = () => {
  const socketUrl = (import.meta.env.VITE_SOCKET_URL || '').trim();
  if (socketUrl) return socketUrl.replace(/\/+$/, '');

  const apiUrl = (import.meta.env.VITE_API_URL || '').trim();
  if (apiUrl.startsWith('http://') || apiUrl.startsWith('https://')) {
    return apiUrl.replace(/\/api\/?$/, '');
  }

  return 'http://localhost:5000';
};

export const resolveProductImageUrl = (src) => {
  if (!src) return '';
  const trimmed = String(src).trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/uploads/')) {
    return `${getBackendOrigin()}${trimmed}`;
  }
  return trimmed;
};
