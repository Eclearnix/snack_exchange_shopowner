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
      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#047857]/45 text-xs font-semibold text-[#0F172A] transition-colors cursor-pointer disabled:opacity-65 whitespace-nowrap"
    >
      {justSynced && !refreshing ? (
        <Check className="h-3.5 w-3.5 text-[#047857]" />
      ) : (
        <RefreshCw
          className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-[#047857]' : ''}`}
        />
      )}
      <span>
        {refreshing ? activeLabel : justSynced ? 'Synced' : label}
      </span>
    </button>
  );
}
