import { useState } from 'react';
import { CupSoda } from 'lucide-react';

export default function ProductImage({ src, alt, className = 'h-12 w-12' }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} rounded-xl bg-[#F3EEFF] border border-[#6D3FE0]/20 flex items-center justify-center shrink-0`}
      >
        <CupSoda className="h-5 w-5 text-[#6D3FE0]" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={`${className} rounded-xl object-cover border border-[#E5E7EB] bg-[#FAFAFC] shrink-0`}
    />
  );
}
