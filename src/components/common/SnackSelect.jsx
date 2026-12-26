import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

export default function SnackSelect({
  value = '',
  onChange,
  options = [],
  placeholder = 'Select...',
  searchable,
  disabled = false,
  className = '',
  size = 'md',
  ariaLabel,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuStyle, setMenuStyle] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const normalizedOptions = useMemo(
    () =>
      (options || []).map((opt) =>
        typeof opt === 'object' && opt !== null
          ? { value: String(opt.value ?? ''), label: String(opt.label ?? opt.value ?? ''), badge: opt.badge, disabled: Boolean(opt.disabled) }
          : { value: String(opt), label: String(opt), disabled: false }
      ),
    [options]
  );

  const selectedOption = useMemo(
    () => normalizedOptions.find((opt) => opt.value === String(value ?? '')),
    [normalizedOptions, value]
  );

  const showSearch = searchable !== undefined ? searchable : normalizedOptions.length > 6;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [normalizedOptions, query]);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const estimatedH = Math.min(300, normalizedOptions.length * 38 + (showSearch ? 52 : 16));
    const spaceBelow = viewportH - rect.bottom - 12;
    const openUpward = spaceBelow < estimatedH && rect.top > spaceBelow;
    const width = Math.max(rect.width, 200);
    const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportW - width - 8));

    setMenuStyle({
      position: 'fixed',
      left: `${left}px`,
      width: `${width}px`,
      ...(openUpward
        ? { bottom: `${viewportH - rect.top + 6}px`, maxHeight: `${Math.max(160, rect.top - 16)}px` }
        : { top: `${rect.bottom + 6}px`, maxHeight: `${Math.max(160, viewportH - rect.bottom - 16)}px` }),
      zIndex: 9999,
    });
  };

  useEffect(() => {
    if (!open) {
      setQuery('');
      return undefined;
    }
    updatePosition();
    const handleOutside = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, normalizedOptions.length, showSearch]);

  const heightClass = size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-10 px-3 text-xs sm:text-sm';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel || placeholder}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full ${heightClass} rounded-xl bg-[#FAFAFC] border ${
          open ? 'border-[#047857] ring-2 ring-[#047857]/15' : 'border-[#E2E8F0] hover:border-[#047857]/50'
        } text-left font-semibold text-[#0F172A] flex items-center justify-between gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      >
        <span className={`truncate ${selectedOption ? 'text-[#0F172A]' : 'text-gray-400'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[#047857] shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        menuStyle &&
        createPortal(
          <div
            ref={menuRef}
            style={menuStyle}
            role="listbox"
            className="rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl p-1.5 flex flex-col overflow-hidden"
          >
            {showSearch && (
              <div className="p-1 pb-1.5 border-b border-[#E2E8F0] mb-1 shrink-0">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-[#475569] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search..."
                    className="w-full h-8 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] pl-8 pr-2.5 text-xs text-[#0F172A] focus:border-[#047857] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="overflow-y-auto space-y-0.5 pr-0.5">
              {filteredOptions.length === 0 ? (
                <p className="px-3 py-2.5 text-xs text-[#475569] text-center">No options found</p>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = opt.value === String(value ?? '');
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onClick={() => {
                        if (opt.disabled) return;
                        onChange?.(opt.value);
                        setOpen(false);
                      }}
                      className={`w-full px-3 py-2 rounded-xl text-left text-xs sm:text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        isSelected
                          ? 'bg-[#ECFDF5] text-[#065F46] font-bold'
                          : 'text-[#0F172A] font-medium hover:bg-[#047857] hover:text-white'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {opt.badge && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/80 border border-[#E2E8F0] text-[#475569]">
                            {opt.badge}
                          </span>
                        )}
                        {isSelected && <Check className="h-3.5 w-3.5 text-[#047857]" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
