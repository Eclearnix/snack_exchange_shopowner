import { useEffect, useState } from 'react';
import { resolveProductImageUrl } from '../../utils/image';

export default function ProductCardBackground({ src, alt = '' }) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveProductImageUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) return null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <img
        src={resolvedSrc}
        alt={alt}
        onError={() => setFailed(true)}
        className="h-full w-full object-cover object-center scale-105 opacity-25 transition-transform duration-500"
      />
      <div className="absolute inset-0 bg-gradient-to-br from-white/85 via-white/75 to-[#F8F7FC]/88" />
    </div>
  );
}
