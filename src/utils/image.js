import { resolveBackendOrigin } from './backendUrl';

export const resolveProductImageUrl = (src) => {
  if (!src) return '';
  const trimmed = String(src).trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/uploads/')) {
    return `${resolveBackendOrigin()}${trimmed}`;
  }
  return trimmed;
};
