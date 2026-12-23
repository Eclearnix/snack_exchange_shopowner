import { useEffect, useState } from 'react';
import { CupSoda } from 'lucide-react';
import { getDefaultProductImage, resolveProductImageUrl } from '../../utils/image';

export default function ProductImage({
  src,
  alt,
  category = '',
  className = 'h-12 w-12',
  variant = 'thumb',
}) {
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const resolvedSrc = resolveProductImageUrl(src);
  const fallbackSrc = getDefaultProductImage(alt, category);
  const displaySrc = !resolvedSrc || failed ? fallbackSrc : resolvedSrc;

  useEffect(() => {
    setFailed(false);
    setFallbackFailed(false);
  }, [resolvedSrc, fallbackSrc]);

  const isBanner = variant === 'banner';

  if (!displaySrc || (failed && fallbackFailed)) {
    return (
      <div
        className={`${className} ${
          isBanner
            ? 'rounded-none bg-gradient-to-br from-[#ECFDF5] via-[#FAFAFC] to-[#A7F3D0]'
            : 'rounded-xl bg-[#ECFDF5] border border-[#047857]/20 shrink-0'
        } flex items-center justify-center`}
      >
        <CupSoda className={isBanner ? 'h-10 w-10 text-[#047857]/70' : 'h-5 w-5 text-[#047857]'} />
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
      className={
        isBanner
          ? `${className} object-contain object-center bg-white`
          : `${className} rounded-xl object-cover border border-[#E2E8F0] bg-[#FAFAFC] shrink-0`
      }
    />
  );
}
