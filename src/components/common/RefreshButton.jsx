import { useEffect, useRef, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';

export default function RefreshButton({
  onClick,
  refreshing = false,
  label = 'Refresh',
  activeLabel = 'Refreshing...',
}) {
  const [justSynced, setJustSynced] = useState(false);
  const wasRefreshing = useRef(false);

  useEffect(() => {
    if (wasRefreshing.current && !refreshing) {
      setJustSynced(true);
      const timer = setTimeout(() => setJustSynced(false), 1800);
      return () => clearTimeout(timer);
    }
    wasRefreshing.current = refreshing;
    return undefined;
  }, [refreshing]);

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={refreshing}
      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#6D3FE0]/45 text-xs font-semibold text-[#1E1B4B] transition-colors cursor-pointer disabled:opacity-65 whitespace-nowrap"
    >
      {justSynced && !refreshing ? (
        <Check className="h-3.5 w-3.5 text-[#22C55E]" />
      ) : (
        <RefreshCw
          className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-[#6D3FE0]' : ''}`}
        />
      )}
      <span>
        {refreshing ? activeLabel : justSynced ? 'Synced' : label}
      </span>
    </button>
  );
}
