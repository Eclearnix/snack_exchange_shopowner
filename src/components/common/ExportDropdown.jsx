import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FileText } from 'lucide-react';

export default function ExportDropdown({
  disabled = false,
  onExportPdf,
  onExportExcel,
  onExportCsv,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const options = [
    { key: 'pdf', label: 'PDF (.pdf)', icon: FileText, onClick: onExportPdf },
    { key: 'excel', label: 'Excel (.xls)', icon: FileSpreadsheet, onClick: onExportExcel },
    { key: 'csv', label: 'CSV (.csv)', icon: Download, onClick: onExportCsv },
  ];

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-xs font-bold text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Export</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && !disabled && (
        <div
          role="menu"
          className="absolute right-0 mt-1.5 w-44 rounded-xl bg-white border border-[#E2E8F0] shadow-lg py-1.5 z-50"
        >
          {options.map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.key}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  opt.onClick?.();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-xs font-bold text-[#0F172A] hover:bg-[#ECFDF5] hover:text-[#047857] transition-colors cursor-pointer"
              >
                <Icon className="h-3.5 w-3.5 text-[#047857] shrink-0" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
