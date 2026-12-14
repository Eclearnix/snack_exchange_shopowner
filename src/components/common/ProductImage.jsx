import { useEffect, useState } from 'react';
import { CupSoda } from 'lucide-react';
import { getDefaultProductImage, resolveProductImageUrl } from '../../utils/image';

export default function ProductImage({ src, alt, category = '', className = 'h-12 w-12' }) {
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const resolvedSrc = resolveProductImageUrl(src);
  const fallbackSrc = getDefaultProductImage(alt, category);
  const displaySrc = !resolvedSrc || failed ? fallbackSrc : resolvedSrc;

  useEffect(() => {
    setFailed(false);
    setFallbackFailed(false);
  }, [resolvedSrc, fallbackSrc]);

  if (!displaySrc || (failed && fallbackFailed)) {
    return (
      <div
        className={`${className} rounded-xl bg-[#EAFCE2] border border-[#4CBB17]/20 flex items-center justify-center shrink-0`}
      >
        <CupSoda className="h-5 w-5 text-[#4CBB17]" />
      </div>
    );
  }

  return (
    <img
      src={displaySrc}
      alt={alt}
      onError={() => {
        if (!failed && resolvedSrc) setFailed(true);
        else setFallbackFailed(true);
      }}
      className={`${className} rounded-xl object-cover border border-[#E5E7EB] bg-[#FAFAFC] shrink-0`}
    />
  );
}
